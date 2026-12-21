import { getSmartImageCapabilities, SMART_IMAGE_MODEL, SMART_IMAGE_MODELS,
  SMART_IMAGE_ASPECTS, SMART_IMAGE_RESOLUTIONS, MAX_IMAGE_BATCH_ITEMS, IMAGE_ASPECTS,
  platformStylePrice, TTS_VOICES, MEDIA_KIND_PLACEMENTS, VIDEO_MODELS, type PlatformStyleInfo } from "@yumina/shared";
import type { ToolDefinition } from "../llm/types.js";
import { UPDATE_PLAN_TOOL } from "./plan.js";
import { editLiveCharacterTool, liveCharacterPartsTool } from "../rig/edit-tools.js";
import { SCREENSHOT_UI, isScreenshotEnabled } from "./screenshot-tool.js";
import { GET_MEDIA_JOB_DEFINITION, LIST_MEDIA_TOOLS_DEFINITION, runMediaToolDefinition } from "./media-tool-defs.js";
import { ALL_MEDIA_KINDS, LIST_GENERATIONS_DEFINITION, generateVideoTool, placementProperties, withPlacementArgs } from "./media-proposal-defs.js";
import { TRANSLATE_CARD_DEFINITION } from "./translate-card-def.js";
import { STUDIO_VOICE_TOOLS } from "./voice-tool-defs.js";
import { smartModelAvailable } from "../generation/smart-availability.js";

/** The assistant picks its own model, so the schema advertises the union across
 *  all of them and normalizeImageProposal narrows the pair down to what the
 *  chosen model really accepts. Advertising one model's list would hide shapes
 *  and sizes the others can do; advertising the union without narrowing would
 *  let a combination reach a provider that rejects it.
 *
 *  Read from the shared table rather than retyped, so a ratio or tier added
 *  there reaches the assistant in the same commit as the creator's own picker. */
/** One line of verifiable fact per model — price, sizes, shapes, seed support.
 *  Deliberately no claim about which draws better: nobody has measured that
 *  here, and inventing it would be spending the creator's money on a guess.
 *  The assistant weighs these and says out loud what it picked and why. */
const IMAGE_TOOL_MODELS = SMART_IMAGE_MODELS.filter(model => smartModelAvailable(model.id)).map(model => {
  const caps = getSmartImageCapabilities(model.id);
  const facts = [
    `~${Math.round(model.estimatedCostUsd * 1000)} mushies/image`,
    caps.resolutions.length ? `sizes ${caps.resolutions.join("/")}` : "one fixed size",
    `${caps.aspectRatios.length} shapes`,
    model.supportsSeed ? "seed supported" : "no seed",
  ];
  return { id: model.id, name: model.name, line: `${model.id} — ${model.name}: ${facts.join(", ")}` };
});
const IMAGE_TOOL_CAPABILITIES = {
  aspectRatios: SMART_IMAGE_ASPECTS.filter(ratio =>
    SMART_IMAGE_MODELS.some(model => (model.aspectRatios as readonly string[]).includes(ratio))),
  resolutions: SMART_IMAGE_RESOLUTIONS,
};

/** The curated voice catalog, one compact line per voice, read from the same
 *  table the editor's voice picker uses so the two cannot drift. Any other
 *  fish.audio id (32 hex) the creator pastes works too. */
const VOICE_CATALOG_LINES = TTS_VOICES.map(v => `${v.id} ${v.labelKey}`).join("; ");

/** One line of verifiable fact per platform base model — derived from
 *  PLATFORM_STYLES and the same price function the generation route charges
 *  with. No quality claims: what each base draws best has not been measured
 *  here, so the assistant only gets the slug, the prompt dialect and the cost. */
export function customImageStyleLines(styles: readonly PlatformStyleInfo[]): string[] {
  return styles.map(style => {
    const sizes = IMAGE_ASPECTS.map(aspect => platformStylePrice(style.slug, aspect.id, 1));
    const low = Math.min(...sizes), high = Math.max(...sizes);
    const price = low === high ? `${low}` : `${low}-${high}`;
    return `${style.slug} — ${style.dialect === "danbooru" ? "prompt as comma-separated Danbooru tags" : "prompt as English natural-language prose"}, ${price} mushies/image`;
  });
}

/** generate_image, with or without 自定义生图. `customStyles` is the list of
 *  platform base models that are ready in this environment right now; null or
 *  empty means custom generation is off, and the schema does not mention it. */
export function generateImageTool(customStyles: readonly PlatformStyleInfo[] | null): ToolDefinition {
  const custom = customStyles && customStyles.length ? customStyles : null;
  const tool: ToolDefinition = {
    type: "function",
    function: {
      name: "generate_image",
      description:
        "Propose one new picture. Nothing is generated or charged until the creator presses Generate on the card this shows; they can edit the prompt there first. Use only when the creator asked for an image that does not exist yet (a map, a portrait, a scene, a cover) or clearly wants one, never to decorate on your own. Write `prompt` in English as a concrete visual description: subject, setting, style, lighting, composition (see \"Writing a picture's prompt\"). No text, letters or UI inside the picture. Call it alone. Once the creator confirms you get the @asset ref(s): place them with edit_custom_ui or write_entry, or make one the cover with set_cover.",
      parameters: {
        type: "object",
        properties: {
          prompt: {
            type: "string",
            description: "The visual description to generate from (English, concrete, no text in the image).",
          },
          model: {
            type: "string",
            enum: IMAGE_TOOL_MODELS.map(model => model.id),
            description:
              "Which generator to run. Judge it yourself from what the picture is for; these are the facts, not a ranking:\n"
              + IMAGE_TOOL_MODELS.map(model => `  ${model.line}`).join("\n")
              + `\nA size or shape a model does not list falls back to that model's default, so pick the size and shape first, then a model that offers them. Default ${SMART_IMAGE_MODEL}. Say why in modelReason.`,
          },
          modelReason: {
            type: "string",
            description: "One short line, in the creator's language, saying why this generator for this picture (e.g. '要 512 的小图标，只有它能直接出' or '普通插画，选了最便宜的'). Shown on the confirmation card beside the model and price.",
          },
          purpose: {
            type: "string",
            description: "One short line, in the creator's language, saying what the image is for (e.g. 'Map of the northern kingdom for the travel panel'). Shown on the confirmation card.",
          },
          aspectRatio: {
            type: "string",
            // Derived, never hand-listed: this enum had drifted to seven ratios
            // while the generator had grown to thirteen, so the assistant could
            // not offer shapes the creator could pick themselves.
            enum: [...IMAGE_TOOL_CAPABILITIES.aspectRatios],
            description: "Picture shape. Portraits 2:3 or 3:4, maps and scenes 3:2 or 16:9, covers 3:4, icons 1:1, wide banners 21:9 or 2:1, tall side panels 9:21 or 1:2. Default 1:1.",
          },
          resolution: {
            type: "string",
            enum: [...IMAGE_TOOL_CAPABILITIES.resolutions],
            description: "Output size. 512 for icons and avatars, 1K for in-card art, 2K for covers and scene art; 4K only when the creator asks for print-scale detail (costs more, takes longer). A size the model does not offer, or none, gives that model's default (2K for most; some models have no size choice).",
          },
          batchSize: {
            type: "integer",
            minimum: 1,
            maximum: 4,
            description: "How many variations to generate (each one is charged). Default 1; offer more only when the creator wants to choose.",
          },
          ...placementProperties(MEDIA_KIND_PLACEMENTS.image),
        },
        required: ["prompt"],
      },
    },
  };
  if (!custom) return tool;
  const params = tool.function.parameters as { properties: Record<string, unknown> };
  tool.function.description += " Two modes: smart (描述生图, the default: the models listed under `model`) and custom (自定义生图: a platform base model on Yumina's own image workers, chosen with `style`). In custom mode the prompt goes to the base model exactly as written, so write it in that base model's prompt dialect.";
  params.properties = {
    mode: {
      type: "string",
      enum: ["smart", "custom"],
      description: "smart = 描述生图 (pick `model`); custom = 自定义生图 (pick `style`; `model` and `resolution` are ignored). Default smart.",
    },
    style: {
      type: "string",
      enum: custom.map(style => style.slug),
      description: "Custom mode only: the platform base model. Facts, not a ranking:\n"
        + customImageStyleLines(custom).map(line => `  ${line}`).join("\n")
        + `\nFor a Danbooru-tag base write \`prompt\` as comma-separated tags (e.g. "1girl, silver hair, school uniform, cherry blossoms, looking at viewer"); for a prose base write English sentences. Custom renders at fixed sizes (${IMAGE_ASPECTS.map(aspect => `${aspect.id} ${aspect.width}×${aspect.height}`).join(", ")}); aspectRatio snaps to the nearest one. Default ${custom[0]!.slug}.`,
    },
    ...params.properties,
  };
  return tool;
}

/** The toolset for one agent run: generate_image re-described for the base
 *  models this environment can actually run. */
export function withCustomImageTool(tools: ToolDefinition[], customStyles: readonly PlatformStyleInfo[] | null): ToolDefinition[] {
  if (!customStyles?.length) return tools;
  return tools.map(tool => tool.function.name === "generate_image" ? generateImageTool(customStyles) : tool);
}

// ── Studio AI: 8-tool agent (Claude Code pattern) ──
//
// The model makes multiple write_* calls in one response (parallel tool use).
// Server collects all calls, converts to SchemaChange[], validates atomically,
// and routes through the executeApplyChanges() pipeline.

// ── Read Tools (auto-execute, no approval) ──

/** Make one of the creator's images the card's cover (run by lib/outside-ai-media.ts runSetCover). */
export const SET_COVER_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "set_cover",
    description: "Make one of the creator's images (an @asset ref or asset id, e.g. from generate_image) the card's cover. Auto-executes. Only for a card that is not published yet; a published card's cover is changed by the creator in the editor, because it goes through review.",
    parameters: {
      type: "object",
      properties: { asset: { type: "string", description: "`@asset:<id>` or the asset id." } },
      required: ["asset"],
    },
  },
};

/** The creator's own voices and the voice plaza (run by lib/tts/assistant-voices.ts listVoicesForAssistant). */
export const LIST_VOICES_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "list_voices",
    description:
      "List voices beyond the curated catalog in write_entry.voice: `mine` are the creator's own (designed, cloned, or kept from the voice plaza), `plaza` are voices people shared, most used first. Each has the id for write_entry.voice or update_settings.narratorVoice, a name, what it sounds like, and the language it suits. Call it when the creator asks for their own voice, a plaza voice, or one the catalog has no fit for; `query` searches the plaza (e.g. 'gentle', '御姐', 'old man').",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Words to search plaza voices by name or description. Omit for the most used." },
      },
    },
  },
};

export const READ_TOOLS: ToolDefinition[] = [
  SET_COVER_TOOL,
  // a live character's parts and a numbered picture of them, for edit_live_character (lib/rig/edit-tools.ts)
  liveCharacterPartsTool("studio"),
  // Eyes and hands on the player's screen, for when a look is worth it (never a routine step).
  ...(isScreenshotEnabled() ? [SCREENSHOT_UI] : []),
  LIST_VOICES_TOOL,
  // a new voice from words (paid, gated like other paid media) and keeping one (lib/studio-tools/voice-tools.ts)
  ...STUDIO_VOICE_TOOLS,
  {
    type: "function",
    function: {
      name: "list_loras",
      description: "The creator's LoRAs that story illustrations can be drawn with: id, name, family (anima or sdxl), status, trained words, and the base models offered (ours, and the creator's own or collected SDXL base models as 'model:<id>'). A LoRA only loads on a base of its own family: set update_settings illustrationBase to match. Bind one to a character with write_entry imageLora (role 'character'), or to the whole card's art style with update_settings illustrationLora. Only 'ready' ones take effect; the creator imports new ones (LoRAs or SDXL base models) in the 插图画风 window (Civitai or Hugging Face link, or .safetensors), not you.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "list_assets",
      description: "Browse/search the creator's asset library with folder bindings. Defaults to this card's bound folders (including descendants), or all owned assets if none are bound. Use scope=all to find other assets. Follow nextOffset until null before concluding a file is absent. Returns folder paths, stable @asset refs, exact filtered total, and pagination.",
      parameters: { type: "object", properties: {
        scope: { type: "string", enum: ["bound", "all"] },
        folderId: { type: "string", description: "Owned folder ID, including its descendants." },
        query: { type: "string", description: "Literal filename substring." },
        offset: { type: "integer", minimum: 0 },
        limit: { type: "integer", minimum: 1, maximum: 100 },
      } },
    },
  },
  {
    type: "function",
    function: {
      name: "view_asset",
      description: "Look at pictures from the creator's library or this card's own files, by @asset ref (from the creator's message, the card's fields, or list_assets). Use it when what a picture shows matters: does a background suit the interface's colours, which portrait is which character, what is on a scene image. The pictures arrive right after the tool results. Up to 4 per call and 40 per request; the newest 8 stay attached, each adding roughly 1-2K input tokens to every later step, so look only when it matters. Pictures the creator referenced in their message are already shown to you. It shows the file, not the card's rendered screen.",
      parameters: { type: "object", properties: {
        assets: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4, description: "@asset:<id> refs (or bare asset ids)." },
      }, required: ["assets"] },
    },
  },
  {
    type: "function",
    function: {
      name: "read_entities",
      description:
        "Read the full content of entities (entry text, TSX code, behavior effects, conditions) by id; the inventory in your context lists ids and metadata only. Batch several ids in one call. For a large TSX file, grep_world for the line numbers, then read around them with offset_lines/limit_lines.",
      parameters: {
        type: "object",
        properties: {
          ids: {
            type: "array",
            items: { type: "string" },
            description:
              'Array of entity IDs to read. Can mix entity types (entries, variables, behaviors, rules, customUI, audio). Special ID: "settings" returns world settings.',
          },
          offset_lines: {
            type: "number",
            description:
              "1-based starting line for TSX content (customUI / rootComponent files). Ignored for non-TSX entities. Default: return from the beginning.",
          },
          limit_lines: {
            type: "number",
            description:
              "Max lines of TSX content to return (max 5000). Without offset_lines and limit_lines the whole file comes back; with only offset_lines, 2000 lines. Ignored for non-TSX entities.",
          },
        },
        required: ["ids"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "grep_world",
      description:
        "Find a literal string (case-sensitive, not a regex) in TSX code, entry content, variable behaviorRules/descriptions and behavior descriptions, optionally scoped to one type or one id. Returns up to 20 matches, each with its entity (type, id, field), line number and ±context_lines of text (default 5): enough to copy an exact `old_code` for edit_custom_ui.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Literal string to find (not a regex). Capitalization must match." },
          scope: {
            type: "string",
            enum: ["customUI", "entries", "variables", "behaviors", "all"],
            description: "Restrict search to one entity type, or 'all' (default). customUI searches tsxCode; entries searches content; variables searches behaviorRules+description; behaviors searches description.",
          },
          id: { type: "string", description: "Restrict search to a specific entity ID (works within any scope). For customUI scope: a component ID or rootComponent filename (e.g. 'homepage.tsx'). Omit to search all entities in the scope." },
          context_lines: { type: "number", description: "Lines of context before/after each match. Default 5, max 20." },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "load_skill",
      description:
        "Load a skill: the conventions for one domain that the tool definitions do not cover. Call it before working in a domain whose skill is not loaded yet.",
      parameters: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: 'Skill name: "world-design" (a whole card, or a system spanning 3+ things: stats, relationships, combat, branching, inventory, time, rosters), "tsx-3d" (3D scenes and 3D models in a card), "tsx-voice" (always-on microphone, spoken lines, character voices, live calls), "tsx-social" (leaderboards, player creations, shared player data), "ui-doc" (visual interface document: part shapes + worked examples for edit_ui_doc), "play-settings" (a frontend\'s Settings button and navigation), "audio" (audio tracks), "lore" (situations and layered worldbuilding), "multiplayer" (联机: friends playing one card together, story rooms and rules files) or "slim" (trimming a heavy lorebook). Core skills (entries, variables, rules, tsx, front-ui) are already loaded; do not reload them.',
          },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read_map",
      description:
        "Read the card's Map: the picture the creator sees in the Studio (Canvas | Map), as text. One block per box the card holds (the game when its code calls AIs, each lorebook, each set of variables, each memory) and one per AI: when it activates, its model, what it gets, what it knows, what it does and which boxes it writes, plus the call a game uses for it (callAi(\"Name\")). Box ids in square brackets are the links. Use it to see who reads and writes what before changing an AI, a lorebook or a variable set, and to describe the card to the creator the way their screen shows it. It lists names only; read_entities has the full text.",
      parameters: {
        type: "object",
        properties: {
          focus: { type: "string", description: "One AI or one box, by name or id (an AI's name, \"lore:card\", \"val:<set id>\", \"mem:conversation\", \"game\"): only it and what it is linked to. Omit for the whole Map." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read_ui_doc",
      description:
        "Read the card's visual interface document (uiDoc), the no-code interface the visual editor and edit_ui_doc edit. Returns a compact summary: pages, every part (id, type, name, phone box x,y w×h, desktop box, key props, style keys, visibility), the theme, plus the card's variables (id/name/type), openings (switch-greeting index → title) and audio track ids that parts refer to. Pass parts:[ids] to also get those parts' full JSON (do this before a detailed restyle of an existing part).",
      parameters: {
        type: "object",
        properties: {
          page: { type: "string", description: "Only list this page (id or name)." },
          parts: { type: "array", items: { type: "string" }, description: "Part ids whose full JSON to return." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "validate_world",
      description:
        "Scan the card for structural problems: undefined variable references in conditions, effects and macros, entries that can never trigger, ids shared across entity types, TSX syntax errors, interface files nothing reaches, inline data: URIs, and more. Returns errors (broken) and warnings (risky, maybe intended). Call it after a batch of writes touching variables, behaviors or entries. Free, no parameters.",
      parameters: {
        type: "object",
        properties: {},
      },
    },
  },
  {
    type: "function",
    function: {
      name: "analyze_token_cost",
      description:
        "Measure the card's per-turn token cost, including the keyword-triggered lore the editor's per-turn estimate leaves out (that footer counts only always-send entries and variable rules). Returns the keyword-lore entry count and pool size, the worst-case lore injected in one turn (bounded by lorebookBudgetCap / lorebookBudgetPercent), the always-send and variable-rule footprint, recursion and cap settings, and, when the pool is heavy with no effective ceiling, a flood-risk advisory with fixes in priority order. Call it when the creator asks about cost or slimming, after a batch of lore-heavy writes (tell the creator the headline number in one sentence), and as step 1 of a slimming pass (slim skill). Advisory only: never delete or rewrite content on its findings without the creator's approval. Free, no parameters.",
      parameters: {
        type: "object",
        properties: {},
      },
    },
  },
  {
    type: "function",
    function: {
      name: "simulate_behaviors",
      description:
        "Run the card's behaviors on the engine alone: free, no model call, nothing saved. Starts from the variables' defaults (override any with `start`), then runs each step the way the game does: a player action (what a button sends), a finished turn (optionally with the variable values the AI would set that turn), a variable being set, or a timer. Returns, per step, which behaviors fired, every variable change and which behavior made it, notifications and notes for the AI, plus the end values. Call it after writing or changing behaviors, or variables they read, to check they do what you meant. It cannot test what the AI writes; say so when you report. A behavior's own code (its code field) does not run here: it runs only in a player's game screen, so its changes never show in this result. Do not rewrite that code because nothing changed here; read it to check it, and ask the creator to try it in the game.",
      parameters: {
        type: "object",
        properties: {
          start: { type: "object", description: "Optional starting values by variable id; dot-paths reach into json variables (\"bag.coins\": 10)." },
          steps: {
            type: "array",
            maxItems: 10,
            description: "1-10 steps, each exactly one of: {\"action\": \"rest\", \"params\": {...}} | {\"turn\": true, \"player\": \"...\", \"reply\": \"...\", \"ai_sets\": {\"hp\": 3}} | {\"set\": {\"hp\": 0}} | {\"clock\": 60}.",
            items: { type: "object" },
          },
        },
        required: ["steps"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "check_rules",
      description:
        "Play the card's multiplayer rules file (settings.multiplayer.rulesFile, or `file`) against itself: free, no model call, nothing saved. Runs it in the game server's sandbox for `games` random tables (default 200, at most 500, stopping after about 20 seconds): random seat counts within the card's range, some seats AI, every move from timeout() or a random legal() move, now and then a junk move apply() should refuse; between moves, when the file has them, seat changes go to onSeat(), timers set in results fire onTimer() in random order, `ai` text requests come back to onAi() with a stub text (sometimes an error such as spend-limit, as a live table can send), `notify` entries are checked against the seats, and canTake() is asked. Returns a summary line plus: games finished/played, the longest game, errors (function, first message, phase, how often), junk moves rejected, the rules' own moves apply() refused, possible leaks (one seat's view showing another seat's hidden data: whose, to whom, which key), and the largest view / legal / aiPrompt sizes against the AI-seat limits, plus seatsAndTimers and aiAndNotices counts. Run it after every change to a rules file and before turning rules mode on; fix every error and leak, then run it again. It cannot judge whether the game is fun or what the AI seats will choose. A REALTIME rules file (a module that exports step(), e.g. `file: \"game.ts\"`) is checked differently: the server's sandbox runs it for `seconds` of game time with `players` players pressing `inputs` (or, with none given, the keys step() reads from an input), someone leaving and coming back when the file has leave()/join(). Returns a summary line plus: stepMs (avg / p99 / max and the share of the server's budget), stateBytes, bytesPerSecond per player, repeatable (does step() give the same result when run again from the same state, as every browser does: `different` > 0 means the game keeps memory outside `state`), errors (load, setup or step failures with the step, numbers that became NaN, too slow, too much data, state too large) and warnings (state that keeps growing, list items without an id, smooth fields that name nothing).",
      parameters: {
        type: "object",
        properties: {
          file: { type: "string", description: "The rules file among the interface files, e.g. \"rules.js\" (turn-based) or \"game.ts\" (realtime). Default: settings.multiplayer.rulesFile; with none set, the one file that exports step()." },
          games: { type: "number", description: "Turn-based: how many games to play, 1-500 (default 200)." },
          seed: { type: "number", description: "Optional: the same seed replays the same games." },
          players: { type: "number", description: "Realtime: how many players, 1-16 (default 2)." },
          seconds: { type: "number", description: "Realtime: game time to play, 2-60 (default 20)." },
          inputs: { type: "array", items: { type: "object" }, description: "Realtime: what a player may be holding down, pressed at random, e.g. [{ \"up\": true }, { \"left\": true, \"fire\": true }]. Default: found from the keys step() reads." },
          options: { type: "object", description: "Realtime: what the host would pass to start({ options })." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_source",
      description:
        "Search the source texts the creator attached to this card (e.g. the novel a fan-work is based on), listed under \"Source texts\" in your context. Literal search; several space-separated words must all appear close together (\"贝尔 艾丝 告白\" finds that scene). Returns matches with chapter index/title, character offset and a snippet. Use it for canon facts: names as this translation writes them, terms, places, who said what, when something happened; then read_source the chapter for the full passage. Auto-executes.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Word(s) to find. Space-separated words must all occur within ~300 characters of each other." },
          source_id: { type: "string", description: "Which source (id from the list). Omit to search all of them." },
          max_results: { type: "number", description: "Hits to return, default 15, max 40." },
          context_chars: { type: "number", description: "Characters of context on each side of a hit, default 120, max 400." },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read_source",
      description:
        "Read part of a source text attached to this card: a chapter by index or by (part of) its title, a slice of a long chapter (offset relative to the chapter), or any absolute character offset (e.g. one search_source returned). At most 12000 characters per call; the result says how to read on. list_chapters:true returns the table of contents instead. Read what the task needs; do not page through a whole novel. Auto-executes.",
      parameters: {
        type: "object",
        properties: {
          source_id: { type: "string", description: "Which source (id from the list). May be omitted when the card has only one." },
          list_chapters: { type: "boolean", description: "Return the chapter list (300 at a time; offset pages it) instead of text." },
          chapter: { type: "string", description: "Chapter index (\"12\") or text in its title (\"第三卷 第二章\")." },
          offset: { type: "number", description: "With chapter: characters into that chapter. Without: absolute character offset in the source." },
          length: { type: "number", description: "Characters to return, default and max 12000." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "web_search",
      description:
        "Search the web. Use it for facts you would otherwise guess: an existing work's characters, names as the fandom writes them, ages, relationships, places, terms, plot order, a game's mechanics; or how something is usually done. Prefer search_source when the creator attached the book. One search per question; search in the work's own language for the best wikis (Chinese: 萌娘百科/B站wiki; Japanese titles in Japanese). Each search costs the creator about 8 mushies from their Yumina balance. Returns up to 8 results with title, url and a short excerpt; read_web_page reads one in full. Auto-executes.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "What to look up, as you would type it into a search engine (\"葬送的芙莉莲 芙莉莲 年龄 身高\")." },
          max_results: { type: "number", description: "Results to return, default 6, max 8." },
          domains: { type: "array", items: { type: "string" }, description: "Optional: only search these sites, e.g. [\"zh.moegirl.org.cn\"]." },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read_web_page",
      description:
        "Read a web page as plain text. Only addresses already in this conversation can be read: ones the creator wrote, ones a web_search returned, or links a page you read listed (list_links). At most 12000 characters per call; the result says how to read on. Some sites refuse servers (Baidu Baike and others): then use the search excerpt or another result. Free. Auto-executes.",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "The page's full address, exactly as it appeared." },
          offset: { type: "number", description: "Characters into the page's text to start at (or, with list_links, links to skip)." },
          length: { type: "number", description: "Characters to return, default and max 12000." },
          list_links: { type: "boolean", description: "Return the links in the page's content (text + url) instead of its text, to follow one." },
        },
        required: ["url"],
      },
    },
  },
  UPDATE_PLAN_TOOL,
  LIST_MEDIA_TOOLS_DEFINITION,
  GET_MEDIA_JOB_DEFINITION,
  // What the creator made recently, wherever they made it (the MCP op of the same name).
  LIST_GENERATIONS_DEFINITION,
  TRANSLATE_CARD_DEFINITION,
];

/** The two tools that reach the internet: left out when web access is off
 *  (STUDIO_WEB=off for everyone, or the creator's own switch). */
export const WEB_TOOL_NAMES = new Set(["web_search", "read_web_page"]);

// ── Write Tools (collected, validated atomically, approval classified) ──

export const WRITE_TOOLS: ToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "write_entry",
      description:
        "Create or update a lorebook entry (character, lore, plot, style, greeting, etc.). An existing id updates only the fields given. Several write_entry calls may go in one reply. Keep one entry's content under ~4,000 CJK characters (~3,000 English words). For a large cast write one entry per character, not one group entry, so keywords load only who is on stage. Several large entries go across several replies (1-2 large writes per reply, continue after the results), never all in one enormous reply.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Descriptive kebab-case ID (e.g. 'tavern-lore', 'alice-greeting')." },
          name: { type: "string" },
          content: { type: "string", description: "Entry text sent to the LLM. Supports {{char}}, {{user}}, {{variableId}} macros." },
          portrait: { type: "string", description: "Character portrait @asset reference (role 'character' only). Empty string removes the portrait." },
          portraitLive: { type: "string", description: "A live character (动态立绘) standing beside the chat (role 'character' only): \"@rig:<id>\" from make_live_character or the creator's live characters. No interface code needed: the card's chat shows her and the platform has the AI name her face at the start of each reply, so her expression follows the story. Empty string removes it. A card with its own interface shows her with <RigCharacter> instead (load_skill('tsx-voice')). When she has her own voice and this write sets no voice, an entry with none takes hers; one with another voice keeps it (the result says so)." },
          imageLora: { type: "object", description: "Story-illustration LoRA: { modelId (from list_loras), weight? (0.1-1.5; default 0.9 for a character, 0.8 for the art style), trigger? (words that call it up; default its first trained word) }. modelId \"\" removes it.", properties: { modelId: { type: "string" }, weight: { type: "number" }, trigger: { type: "string" } }, required: ["modelId"] },
          voice: { type: "string", description: `Voice this character's dialogue is read aloud in when the player turns on voice readout (role 'character' only; the player's own voice pick yields to it). A fish.audio voice id, 32 lowercase hex. Curated: ${VOICE_CATALOG_LINES}. For the creator's own voices or the voice plaza, call list_voices. Match the character's gender/age/temperament and the card's language; set it only when the creator asks for voices or is setting up readout. Empty string removes it (the AI then casts one from the player's pool).` },
          role: { type: "string", enum: ["system", "character", "personality", "scenario", "lore", "plot", "style", "example", "greeting", "custom"], description: "'character' makes the entry a character: only then do portrait and voice apply (the editor's 「这是一个角色」 switch). Use it for every cast member's main entry." },
          section: { type: "string", enum: ["system-presets", "examples", "chat-history", "post-history"] },
          keywords: { type: "array", items: { type: "string" }, description: "Trigger words for chat-history entries." },
          enabled: { type: "boolean" },
          depth: { type: "number", description: "For chat-history: inject N messages from the end." },
          tags: { type: "array", items: { type: "string" } },
          apiRole: { type: "string", enum: ["system", "user", "assistant"] },
          conditions: { type: "array", items: { type: "object", properties: { variableId: { type: "string" }, operator: { type: "string" }, value: {}, valueRef: { type: "string", description: "Compare with another variable's current value (its id or dot-path) instead of the literal value." } } }, description: "State conditions: [{ variableId, operator, value }]. To compare two variables, give valueRef: 'otherVariable' instead of value." },
          conditionLogic: { type: "string", enum: ["all", "any"] },
          alwaysSend: { type: "boolean" },
          matchWholeWords: { type: "boolean" },
          secondaryKeywords: { type: "array", items: { type: "string" } },
          secondaryKeywordLogic: { type: "string", enum: ["AND_ANY", "AND_ALL", "NOT_ANY", "NOT_ALL"] },
          preventRecursion: { type: "boolean", description: "Stop this entry's content from triggering more entries." },
          excludeRecursion: { type: "boolean", description: "Don't trigger this entry during recursive scans." },
          folderId: { type: "string", description: "Folder ID for editor organization (UI-only, no prompt effect). If the folder doesn't exist it's auto-created with this id as its name; user can rename it later." },
          position: { type: "number", description: "Position in section (auto-calculated if omitted)." },
          worldbookId: { type: "string", description: "The situation (worldbook) this entry belongs to (see write_worldbook). Omit or \"\" = the always-on Core. An entry in a situation is sent only while that situation is on, and then by its own alwaysSend/keyword/condition rule, so alwaysSend means 'always while the situation is on'." },
          audience: { type: "string", enum: ["ai", "player", "both"], description: "Who gets this entry's content: 'ai' (prompt only, e.g. hidden director notes), 'player' (interface only; the model never sees it), 'both' (default)." },
          initialVariables: { type: "object", description: "GREETING entries only: map of variableId → starting value seeded into session state when a player picks this opening (route/scenario preset). e.g. { \"route\": \"mayu\" }. Condition-mode worldbooks and conditional entries key off the seeded value." },
          links: {
            type: "array",
            description: "Links from this entry to other entries (the creator sees them as wires on the canvas and under 关联). kind \"depends\": this entry is sent to the AI only when `to` is sent; \"loads-with\": whenever `to` is sent, this one is sent too; \"before\": when both are sent, this one comes first in the prompt. Replaces the entry's links; [] removes them. Max 32. Use them only when one entry really needs another (a secret that only makes sense with its setting), never to group entries.",
            items: { type: "object", properties: { to: { type: "string", description: "The other entry's id." }, kind: { type: "string", enum: ["depends", "loads-with", "before"] } }, required: ["to", "kind"] },
          },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_variable",
      description:
        "Create or update a variable (HP, gold, flags, inventory, etc.). An existing id updates only the fields given. Write behaviorRules: it is how the AI knows when and how to change the value.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Kebab-case ID (\"combat-hp\"), used in {{id}} macros and [id: op value] directives." },
          name: { type: "string" },
          type: { type: "string", enum: ["number", "string", "boolean", "json"] },
          defaultValue: {
            description:
              "Default value as a JSON value of the variable's `type`, never a quoted string: number 0, boolean false, json [] or {}, string \"text\". Not \"0\", \"false\" or \"[]\".",
          },
          min: { type: "number" },
          max: { type: "number" },
          behaviorRules: { type: "string", description: "Detailed instructions for the AI: when to change it, by how much, edge cases." },
          description: { type: "string" },
          scope: { type: "string", enum: ["narrative", "setup"], description: "Omit (or 'narrative') for ordinary game state, which per-message snapshots capture and revert/branch/opening-switch restore. 'setup' for a once-at-start choice written by a pre-game screen (e.g. the cast the player picked) that must survive the player picking an opening; without it the choice resets to default then. See world-design Pattern 7." },
          internal: { type: "boolean", description: "true for engine bookkeeping nobody should see, e.g. the json history array a random list-pick uses for its cooldown (a random pick's historyVar). Kept like any variable, but hidden from the creator's Variables list and never put in <game-state>." },
          aiAccess: { type: "string", enum: ["write", "read", "none"], description: "What the AI may do with it. 'write' (default): in <game-state> and changeable by directives, for what only the AI can judge (affinity, mood). 'read': in <game-state> marked read-only and the AI's directives on it are dropped, for engine-owned state the AI narrates but never changes (phase, rating, settlement result); drive it from behaviors or the interface. 'none': never sent to the AI (ledgers, counters), still usable in conditions, behaviors and interface code. Prefer 'read'/'none' to behaviorRules prose like \"don't touch this\": the engine enforces it." },
          activation: { type: "object", description: "When the variable is in play (same shape as a worldbook's activation). Omit = always. { mode:'manual' }: gated by `enabled` and @vars.enabled.<id> toggles from behaviors. { mode:'conditions', conditions:[{variableId,operator,value}], conditionLogic:'all'|'any' }: active while they match (valueRef works; it may gate on itself, e.g. 'show rage only while > 0'). { mode:'greeting', greetingIds:[...] }: active only on those openings. An inactive variable leaves <game-state> and the player's screen and rejects AI writes, but keeps its value for conditions, behaviors and interface code." },
          enabled: { type: "boolean", description: "Enable gate's starting value (default true). For activation mode 'manual': start false, then a behavior effect on path '@vars.enabled.<id>' turns it on." },
          worldbookId: { type: "string", description: "The situation (worldbook) this variable belongs to (see write_worldbook). Omit or \"\" = Core (always on). While the situation is off the variable behaves as inactive (see activation), on top of its own activation and enabled gates." },
          precise: { type: "boolean", description: "Precise tracking (the editor's 「精准追踪」): after each reply a small decision model, not the narrator, sets this variable, so it moves with the story. On by default for a new number or boolean variable and a string with `options`; pass false only for a value something else owns (a counter a behavior drives, a player's pick). Ignored for aiAccess 'read'/'none', internal and json variables." },
          deltaDown: { type: "number", description: "Precise tracking, numbers: the most it may fall in one turn (≥ 0). Default 15% of max−min, or 10 without a range." },
          deltaUp: { type: "number", description: "Precise tracking, numbers: the most it may rise in one turn (≥ 0). Default 15% of max−min, or 10 without a range." },
          options: { type: "array", items: { type: "string" }, description: "String variables: the fixed values it may take (e.g. mood: 平静/开心/生气). With options it is precise-tracked by default: the decision model picks one each turn." },
          set: {
            description:
              "The named set this variable is grouped in, e.g. { id: \"tavern-stats\", name: \"Tavern stats\" } or just \"tavern-stats\" for a set that already exists. A set named for the first time is created on the card, so one call makes the set and files the variable in it. Grouping only: it does not change when the variable is in play, whether it is kept, or who may write it. A custom AI can then be shown the whole set by naming it in sees.variables. \"\" takes the variable out of its set.",
          },
          persist: { type: "string", enum: ["player"], description: "'player': kept for the player across every playthrough of the card (clears, unlocked endings, collected CGs); a new chat starts from the saved value. Omit for ordinary per-chat state." },
          perPlayer: { type: "boolean", description: "Multiplayer story (settings.multiplayer mode 'story'): every player in the room has their own value, like a character sheet (name, class, hp, inventory). Every player starts from defaultValue. The interface shows each player theirs; the AI sees everyone's and changes one with [id@PlayerName: …]. Behaviors that use it run once per player on that player's value (a press: only the presser's); {{id}} in entries reads the host's. Not secret (card code can read every seat), and not for formula variables. Playing alone it is an ordinary variable. false turns it off." },
          formula: { type: "string", description: "Number variables: a formula the engine works out after every change (公式数值), e.g. '基础攻击 * (1 + 等级 * 0.1)' or 'min(40, 40 - len({dead-names}))'. Names are variable names or ids ({name-with-symbols} braces); + - * / % ^, comparisons, && ||, and min max floor ceil round abs len sum clamp if. The AI reads it, never writes it. Use instead of asking the AI to keep a derived number in step." },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_behavior",
      description:
        "Create or update a behavior: WHEN an event happens, IF its conditions hold, THEN its effects apply. An existing id updates only the fields given.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          when: {
            type: "object",
            description: "Event pattern: { eventType: 'turn:complete'|'message:user'|'message:ai'|'session:start'|'state:changed'|'state:crossed'|'action:fired'|'clock:every', match?: { field: { operator, value } } }. 'clock:every' with match { seconds: { operator: 'eq', value: N } } runs every N seconds while the game is open. 'action:fired' events from a button may carry params (商品, 价格): read them anywhere in the behavior as {参数.名字} (condition values, effect values, notices).",
          },
          conditions: { type: "array", items: { type: "object", properties: { variableId: { type: "string" }, operator: { type: "string" }, value: {}, valueRef: { type: "string", description: "Compare with another variable's current value (its id or dot-path) instead of the literal value." } } }, description: "State conditions: [{ variableId, operator, value }]. To compare two variables, give valueRef: 'otherVariable' instead of value." },
          conditionLogic: { type: "string", enum: ["all", "any"] },
          elseMessage: { type: "string", description: "A notice shown to the player when this behavior's event happens but its conditions do not hold ('金币不够，还差 {参数.价格}')." },
          custom: { type: "boolean", description: "自定义: the behavior is a declared slot that code implements (its `code`, or api.executeAction(id) from the interface); its when/if/then do not run it. Set it when the creator picked 自定义 on the canvas or wants a behavior only code can do; keep it when you implement one." },
          code: { type: "string", description: "代码行为: JavaScript run in the card's sandbox when the behavior fires (only while the game is open). It gets ctx: vars, get(name), set(name,v), add(name,n), push(name,x), toast(text), say(text), callAi(ai,input) → Promise, random(a,b), event. Only for what conditions and effects cannot say (parsing, settling a game, multi-step logic)." },
          then: {
            type: "array",
            items: { type: "object", properties: { type: { type: "string" }, path: { type: "string" }, value: {}, operation: { type: "string" }, valueRef: { type: "string" }, valueRandom: { type: "object" } } },
            description: "Effects: [{ type:'set', path:'variableId', value:..., operation:'set'|'add'|'subtract'|'multiply'|'toggle'|'append'|'merge'|'push'|'delete' }] (merge/push/delete for json variables; path may be a dot-path into one). The value can be a literal, valueRef (another variable's value), or valueRandom (a random draw resolved at fire time): { kind:'range', min, max, integer? } | { kind:'dice', count, sides, modifier? } | { kind:'list', candidates:[...], weights?:[...], cooldown?:N, historyVar?:'var', onExhausted?:'full'|'keep' }. For a list draw the operation must be 'set'. Also: { type:'emit', event:{ type:'ui:notification', message:'...' } }. System paths: '@vars.enabled.<variableId>' with a boolean value toggles that variable's enable gate (see write_variable activation); '@worldbooks.on.<worldbookId>' with a boolean value switches a manual- or keywords-mode scenario on/off for the session.",
          },
          priority: { type: "number" },
          enabled: { type: "boolean" },
          cooldownTurns: { type: "number" },
          maxFireCount: { type: "number" },
          chance: { type: "number", description: "0-100: probability this behavior fires when it otherwise would. Omit/100 = always. Use for 'sometimes it happens' random events." },
          description: { type: "string" },
          worldbookId: { type: "string", description: "The situation (worldbook) this behavior belongs to (see write_worldbook). Omit or \"\" = Core (always on). It never fires while its situation is off; this is re-checked at each hop of a chain, so a situation switched on mid-chain joins the later hops." },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_custom_ui",
      description:
        "Create or replace a file of the card's interface code (rootComponent: one set of files that renders the whole screen). `id` is the filename (e.g. 'index.tsx', 'homepage.tsx', 'bubble.tsx'); the entry file `index.tsx` is what mounts. Screens are TSX: React with the useYumina() hook and the Chat/MessageList/MessageInput building blocks; .ts/.js files (e.g. a multiplayer rules file) are plain modules. The id is the file written only when it is an existing file or a new name ending .tsx, .ts, .jsx or .js; any other id (page.html, data.json, notes.md, rules.mjs, or no extension) overwrites the entry file. For a small change to existing code use edit_custom_ui: it sends less and avoids output truncation.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Filename inside rootComponent.files (e.g. 'index.tsx', 'homepage.tsx', 'rules.js')." },
          name: { type: "string" },
          language: { type: "string", enum: ["tsx", "html", "markdown"], description: "Leave it out; it is ignored." },
          tsxCode: { type: "string", description: "The file's source. Use the useYumina() SDK, never fetch, localStorage or window.location directly." },
          description: { type: "string" },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "edit_custom_ui",
      description:
        "Change existing interface code by search-and-replace; prefer it to write_custom_ui for changes. old_code must appear exactly once in the current file; if it appears 0 or 2+ times, include more surrounding lines.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Filename inside rootComponent.files (e.g. 'index.tsx', 'homepage.tsx'). A lorebook entry id edits that entry's text the same way. Variables, behaviors and situations have their own write tools." },
          old_code: { type: "string", description: "The exact text to replace, copied verbatim; must appear exactly once." },
          new_code: { type: "string", description: "Replacement code snippet." },
        },
        required: ["id", "old_code", "new_code"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "set_ui_knobs",
      description:
        "Set style knobs on a card whose hand-written frontend has been decomposed (uiDoc.base.groups). Each knob is a colour, display text or size the base code reads from a generated module. To restyle such a frontend use knobs; never edit its code for a change a knob covers. Knob ids and current values are in the world snapshot under 界面旋钮. Color knobs take any CSS color; number knobs a bare number (the code fixes the unit); text knobs the display string.",
      parameters: {
        type: "object",
        properties: {
          knobs: {
            type: "array",
            description: "Knob edits to apply atomically.",
            items: {
              type: "object",
              properties: {
                id: { type: "string", description: 'Knob id, e.g. "night.title-color".' },
                value: { description: "New value: string for color/text knobs, number for number knobs." },
              },
              required: ["id", "value"],
            },
          },
        },
        required: ["knobs"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_ui_knob_groups",
      description:
        'Install the style-knob groups of a card\'s preserved base frontend: the 拆积木 (decompose) step that makes a hand-written frontend editable in the visual builder without code. Replaces any existing groups. Do it all in one reply, in this order: (1) read the base file(s); (2) with edit_custom_ui calls, rewrite each chosen visual constant to read from the generated knobs module: import K from the generated root _knobs.tsx using a path relative to each file you touch (root file: `import K from "./_knobs";`; components/Hero.tsx: `import K from "../_knobs";`; deeper directories need another ../ per level), replace the literal with K["<knob-id>"] (JSX attribute position: attr={K["…"]}; JSX text position: {K["…"]}; inside a template literal: ${K["…"]}), and tag each visual region\'s outermost JSX element with data-knob-group="<group-id>"; (3) last, call this tool with groups whose knob values are exactly the literals you removed, so at default values the card renders pixel-identical to before. The groups are refused if a knob id is never read as K["id"] in the code, a K["…"] reference has no matching knob, a file reads K[…] without importing the root knobs module by the correct relative path, or a group id never appears as data-knob-group. A card with no uiDoc yet is wrapped automatically (its current frontend becomes the preserved base). Lift only high-value constants (theme colours, display strings, key font sizes and spacings): 3-8 groups matching the visible regions, a handful of knobs each. Number knobs: give unit ("em"/"px"/"rem") and sensible min/max/step for the builder\'s slider and drag handle; unitless ratios (line-height) get no unit.',
      parameters: {
        type: "object",
        properties: {
          groups: {
            type: "array",
            description: "The full decomposition; replaces existing groups. One group per visible region of the frontend.",
            items: {
              type: "object",
              properties: {
                id: { type: "string", description: 'Region id, kebab-case, used in data-knob-group="<id>" (e.g. "night").' },
                label: { type: "string", description: 'Human region name shown in the builder, in the card\'s language (e.g. "夜晚横幅").' },
                knobs: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string", description: 'Knob id namespaced under the region with a dot: "night.title-color". The code reads K["<id>"].' },
                      label: { type: "string", description: "Human name shown beside the control (e.g. \"标题颜色\")." },
                      kind: { type: "string", enum: ["color", "text", "number"] },
                      value: { description: "Default value: exactly the literal removed from the code (string for color/text, bare number for number)." },
                      min: { type: "number", description: "number knobs: slider lower bound." },
                      max: { type: "number", description: "number knobs: slider upper bound." },
                      step: { type: "number", description: "number knobs: slider step." },
                      unit: { type: "string", description: 'number knobs: the unit the CODE applies around the number ("em", "px", "rem"). Omit for unitless ratios.' },
                    },
                    required: ["id", "label", "kind", "value"],
                  },
                },
              },
              required: ["id", "label", "knobs"],
            },
          },
        },
        required: ["groups"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "edit_ui_doc",
      description:
        'Edit the card\'s visual interface document (uiDoc): no code, and the creator can keep editing the result in the visual editor. Prefer it to write_custom_ui/edit_custom_ui for anything parts can express (load_skill "ui-doc" first for part shapes and examples; read_ui_doc for current ids). Ops run in order and apply together or not at all; the doc is validated against the engine schema (unknown fields, bad references and missing variables are refused with the reason) and recompiled, so play updates at once. A card with no document gets one (plain chat stays underneath; a hand-written frontend is kept as the base layer). Variables may be given by id or exact name. Ops: add_page{name,id?,height?,background?,copyFrom?} · update_page{page,patch} · rename_page{page,name} · remove_page{page} · set_entry_page{page} · set_play_settings{mode:"shared"|"custom",page?,name?} · add_part{page?,part,index?} (part without id → id minted and reported) · update_part{id,patch} (JSON merge patch: objects merge, null removes a field, arrays replace; desktop:null hides on wide screens, desktop:"same" follows the phone box) · remove_part{id} · move_part{id,to_page} · reorder{id, to:"front"|"back"|"forward"|"backward" or z} · set_theme{preset?:{id,accent?,font?,radius?}, tokens?:{"--yc-…":value|null}, fonts?, css?} · set_chat{messageStyle?, rules?} (the platform chat underneath a card with no chat part: the same messageStyle/rules a chat part takes, null clears; e.g. rules:[{id:"choices",name:"选项",match:{kind:"wrap",open:"<choices>",close:"</choices>"},show:"choices",options:{block:true}}] turns a <choices> block of "title|text" lines into buttons) · apply_look{id,look} (one-click style for a choice/field/popup/card list/button; only style fields change) · detach_to_code{} (only when the creator explicitly wants to leave the visual editor; alone in its call).',
      parameters: {
        type: "object",
        properties: {
          ops: {
            type: "array",
            items: {
              type: "object",
              properties: {
                op: { type: "string", enum: ["add_page", "update_page", "rename_page", "remove_page", "set_entry_page", "set_play_settings", "add_part", "update_part", "remove_part", "move_part", "reorder", "set_theme", "set_chat", "apply_look", "detach_to_code"] },
                page: { type: "string", description: "Page id or name (default: the entry page)." },
                id: { type: "string", description: "Part id (update_part/remove_part/move_part/reorder) or new page id (add_page)." },
                name: { type: "string" },
                part: { type: "object", description: "add_part: the full part JSON (type + x,y,w,h on the 375-wide phone canvas + type fields; optional desktop box on the 1024×640 canvas)." },
                patch: { type: "object", description: "update_part/update_page: JSON merge patch." },
                to_page: { type: "string" },
                to: { type: "string", enum: ["front", "back", "forward", "backward"] },
                z: { type: "number" },
                index: { type: "number" },
                height: { type: "number" },
                background: { type: "object" },
                copyFrom: { type: "string" },
                preset: { type: "object", description: "set_theme: { id, accent?, font?: sans|serif|mono|rounded, radius?: sharp|soft|round }" },
                tokens: { type: "object" },
                fonts: { type: "array", items: { type: "object" } },
                css: { type: "string" },
                messageStyle: { type: "object", description: "set_chat: the platform chat's message style (same shape as a chat part's messageStyle)." },
                rules: { type: "array", items: { type: "object" }, description: "set_chat: the platform chat's 特殊写法 rules (same shape as a chat part's rules)." },
                mode: { type: "string", enum: ["shared", "custom"], description: "Shared by default. Custom requires an explicit creator choice of a custom settings page." },
                look: { type: "string", description: "apply_look: a look id from read_ui_doc LOOKS (e.g. choice-glass, button-outline)." },
              },
              required: ["op"],
            },
          },
        },
        required: ["ops"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_audio",
      description:
        "Create or update an audio track (BGM, SFX, or ambient). Use @asset:{id} for uploaded audio URLs.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          type: { type: "string", enum: ["bgm", "sfx", "ambient"] },
          url: { type: "string", description: "Audio URL or @asset:{id} reference." },
          loop: { type: "boolean" },
          volume: { type: "number" },
          fadeIn: { type: "number" },
          fadeOut: { type: "number" },
          maxDuration: { type: "number", description: "Auto-stop after N seconds (useful for SFX)." },
          aiNote: { type: "string", description: "AI music pick (the editor's 「什么时候放」 / 「什么事发生时放一次」 field): one line saying when this track fits, e.g. 'tense fights and chases' / '夜里两人独处、气氛暧昧时'. A bgm/sfx track with a note joins smart tracking's pool: after each reply a decision model plays the BGM whose note fits the scene and fires an SFX whose note matches what just happened. No note = only rules, playlists and the story model's own directives play it. Empty string removes it." },
          allowAiControl: { type: "boolean", description: "false reserves the track for behaviors/playlists/scripts: neither the story model nor smart tracking may play it (its aiNote is then ignored). Default true." },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_scene_image",
      description:
        "Create or update a scene image: a picture that appears on its own when the story reaches the moment `scene` describes (picked after the reply by default; an empty `scene` means it only appears where its [image: id] code is pasted). Use short ids like img1. url is @asset:{id} (an uploaded picture) or an https URL, never a data: URI. With no asset id yet, write the scene text and leave url empty; the creator uploads the picture in the editor.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Short handle the AI reproduces, e.g. img1." },
          name: { type: "string" },
          url: { type: "string", description: "@asset:{id} or https URL. Empty until the creator uploads." },
          scene: { type: "string", description: "When to show it, as a condition of one or two sentences. After every reply smart tracking asks, per image, whether it holds this turn, and shows the picture if so (again each time it holds). Write a checkable condition, e.g. 'Aria first takes off her hood in front of {{user}}': not a caption, and not 'always' unless it should appear every reply." },
          hint: { type: "string", description: "Optional teaser the player sees in the gallery before the picture is revealed." },
          greetingIds: { type: "array", items: { type: "string" }, description: "Restrict to these opening (greeting entry) ids. Empty = every opening." },
          allowAiControl: { type: "boolean", description: "false keeps it out of the AI's list (manual [image:…] use only)." },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_settings",
      description:
        "Update the card's name and description, story-AI and lorebook settings, player identity, voices, smart tracking and multiplayer (联机). The story AI's settings follow the PLAYER by default: it runs on the player's own model, reply length and sampling. The card's temperature/topP/topK/minP/frequencyPenalty/presencePenalty apply only with samplingPolicy \"author\"; its maxTokens never overrides the player's reply length; the story AI's model stays the player's (recommendedModel is only a suggestion). Other AIs on the card can request their own model: write_worldbook station.model. Leave sampling alone unless the creator wants a fixed style for this card. Out-of-range numbers are clamped and reported.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "The card's title as players see it in the library. Short and specific; never a template name such as 角色聊天 / 世界模拟." },
          description: { type: "string", description: "One or two sentences players read on the card before opening it: the hook, not a summary of every system." },
          maxTokens: { type: "number", description: "Default reply length in tokens (256–32768). Only a fallback: the player's own reply length always wins. Rarely worth setting." },
          temperature: { type: "number", description: "Story AI temperature (0–1.5). Only applies with samplingPolicy \"author\"." },
          samplingPolicy: {
            type: "string",
            enum: ["player", "author"],
            description: "Whose sampling the story AI uses. \"player\" (default): the player's own settings. \"author\": this card's temperature/topP/topK/minP/penalties, clamped to safe ranges. Set \"author\" only when the creator asks for a fixed style; the story AI's reply length and model stay the player's either way.",
          },
          recommendedModel: { type: "string", description: "The model the creator suggests for this card, shown to players as a suggestion, never forced. Must be an exact model id from Yumina's catalog (an unknown id is rejected). \"\" removes it." },
          playerName: { type: "string" },
          speakerBubbles: { type: "boolean", description: "The default chat splits one reply into a bubble per speaker when lines open with a character's name ('沈霏：…'). For group scenes / idol simulators." },
          composeAssist: { type: "boolean", description: "帮我写 in the player's input box (on by default): the AI writes the player's next move or expands what they typed, on the player's chosen model. Set false only when the player's own wording is the game (riddles, passwords, typed choices)." },
          memories: {
            type: "array",
            items: { type: "object" },
            description: "The card's memories, by name. Replaces the whole list: [{ id, name, note?, kind? }]. Only kind \"transcript\" creates a memory: one the game writes to, for a card whose screen or game runs the scene instead of a chat. The card's code adds lines with api.addToMemory(id, { who, text, data? }), a called AI (trigger 'ui') adds its own words with station.addsTo: [id] and reads the last lines with station.sees.memories: [{ id, limit }]. Use it instead of keeping a transcript in a json variable. Every other entry only names a memory that other fields make: the conversation (id \"conversation\"); a situation's own memory (a narrator station with history \"own\": \"pool-<its id>\"; stations sharing a memoryPool: that pool's id); a called AI's thread (sees.ownThread: \"thread:<its id>\"); a worker's notes (\"notes:<its id>\"). Names change nothing the AI reads. A name for an id the card does not have is kept unused, and the result lists the ids it has.",
          },
          replyRules: {
            type: "array",
            items: { type: "object" },
            description: "回复处理: replaces the whole list. Rules that take tagged blocks out of the AI's reply: [{ id, name?, match: { tag: '状态' } (matches <状态>…</状态>, 【状态】…【/状态】, [状态]…[/状态]) | { pattern: 'regex, group 1 = content' }, hide?: true (the player does not see it), to?: [{ kind: 'fields' } (each 'name: value' line into the variable of that name/id) | { kind: 'variable', variableId, op?: 'set'|'append'|'push' } | { kind: 'event', name? } | { kind: 'channel', channel } (the card's interface hears it with api.onAiOutput(channel, cb))] }]. Use instead of telling the card's code to parse the reply; still tell the AI (in an entry) to write the block.",
          },
          topP: { type: "number", description: "Story AI top-p (0.05–1). Only applies with samplingPolicy \"author\"." },
          frequencyPenalty: { type: "number", description: "Story AI frequency penalty (−1 to 1). Only applies with samplingPolicy \"author\"." },
          presencePenalty: { type: "number", description: "Story AI presence penalty (−1 to 1). Only applies with samplingPolicy \"author\"." },
          topK: { type: "number", description: "Story AI top-k (0–200, 0 = off). Only applies with samplingPolicy \"author\"." },
          minP: { type: "number", description: "Story AI min-p (0–0.5). Only applies with samplingPolicy \"author\"." },
          lorebookScanDepth: { type: "number", description: "How many recent messages to scan for keyword triggers (1–20, default 2; 3–6 is plenty for most cards). Deeper keeps old lore firing long after the story moved on." },
          lorebookRecursionDepth: {
            type: "number",
            description:
              "How many extra passes re-scan triggered entries' own text for more keywords (0–10, default 0). Above 0, entries trigger each other and can cascade into most of the lorebook every turn. Keep 0 unless the card needs chained reveals.",
          },
          lorebookBudgetCap: {
            type: "number",
            description:
              "Hard ceiling (tokens, 0–1000000) on keyword-triggered lore sent per turn. 0 = no cap (default): every matched entry is sent, the usual cause of runaway per-turn cost on lore-heavy cards. E.g. 20000-30000 as a safety ceiling.",
          },
          lorebookBudgetPercent: {
            type: "number",
            description:
              "Lore injection budget as a percent of maxContext (5–100, default 100 = no extra limit). Lower it (e.g. 25) to bound lore as a fraction of the window; never near 0, which drops every keyword entry. The effective ceiling is min(lorebookBudgetCap, lorebookBudgetPercent% of maxContext).",
          },
          illustrationLora: { type: "object", description: "Story-illustration LoRA: { modelId (from list_loras), weight? (0.1-1.5; default 0.9 for a character, 0.8 for the art style), trigger? (words that call it up; default its first trained word) }. modelId \"\" removes it.", properties: { modelId: { type: "string" }, weight: { type: "number" }, trigger: { type: "string" } }, required: ["modelId"] },
          illustrationBase: { type: "string", description: "The base model story illustrations are drawn on: \"turbo\" (default, Anima), \"detailed\" (Anima), \"vivid\" (SDXL) or \"plat:<slug>\" (SDXL), or \"model:<id>\" (a creator's own SDXL base model; list_loras lists every one offered). The card's LoRAs must be of the same family (list_loras gives each one's family). Players can still pick their own. \"\" resets it." },
          narratorVoice: { type: "string", description: "Voice readout: the fish.audio voice id (32 hex, same catalog as write_entry.voice) narration is read in; a speaking character with no voice of its own falls to it too. Empty string removes it." },
          voiceInputMode: { type: "string", enum: ["confirm", "auto"], description: "Hold-to-talk voice input on release: 'confirm' (default) fills the input box for the player to review, 'auto' sends it as spoken. The player can override." },
          continuity: {
            type: "object",
            description: "Smart tracking (the editor's 「智能追踪」): after each reply a small decision model updates precise variables and picks music/SFX/scene images from the author's cues. Only pass the keys you change.",
            properties: {
              enabled: { type: "boolean", description: "Master switch, default true. false = no precise tracking, no AI music pick, and scene images fall back to the story model's [image: id]." },
              bgm: { type: "boolean", description: "false = BGM tracks' aiNote is ignored (default true)." },
              sfx: { type: "boolean", description: "false = SFX tracks' aiNote is ignored (default true)." },
              images: { type: "boolean", description: "false = the story model places scene images itself with [image: id] instead of the per-image condition check (default true)." },
              music: {
                type: "object",
                properties: {
                  overRules: { type: "boolean", description: "true = an AI music pick takes over even while a conditional-BGM rule is active. Default false (rules win)." },
                  once: { type: "boolean", description: "true = an AI-picked track plays once, then the default playlist resumes. Default false (loops until switched)." },
                  duck: { type: "boolean", description: "Lower BGM while an AI-picked SFX plays. Default true." },
                },
              },
            },
          },
          multiplayer: {
            type: "object",
            description: "联机: whether friends can play this card together. Off by default; a card shows no multiplayer entry anywhere until it is on. Only the keys you pass change; null turns it off and keeps the rest. Load the multiplayer skill before setting it up. mode \"story\" (一起讲故事): friends share one session, each round's actions merge into one turn and the card's AI narrates it. mode \"rules\" (自定义): the card's own game runs on the server and the platform runs the room around it (open, invite, AI seats, start, who won, play again); the card's interface draws only the game. Name the game file: rulesFile for a turn-based rules file, realtimeFile for a realtime rules file (exports step). The file must already be an interface file: write it, run check_rules, then set it here.",
            properties: {
              enabled: { type: "boolean", description: "true = friends can join; false = off. Defaults to true on a first setup." },
              mode: { type: "string", enum: ["story", "rules"] },
              minSeats: { type: "number", description: "Fewest people at a table, 2-12 (default 2)." },
              maxSeats: { type: "number", description: "Most people at a table, 2-12 (default 6)." },
              roles: {
                type: "array",
                description: "Story mode, optional: the parts a joiner can pick. Replaces the whole list. entryId links a character entry of this card; note is one line the joiner sees. [] removes them.",
                items: {
                  type: "object",
                  properties: { id: { type: "string" }, name: { type: "string" }, entryId: { type: "string" }, note: { type: "string" } },
                  required: ["name"],
                },
              },
              rolesRequired: { type: "boolean", description: "Story mode: a joiner must take a free role (default false). Needs roles." },
              rulesFile: { type: "string", description: "Custom mode, turn-based: the rules file's path among the interface files, e.g. \"rules.js\". \"\" clears it." },
              realtimeFile: { type: "string", description: "Custom mode, realtime: the realtime rules file's path (exports config, setup, step; bot for AI seats), e.g. \"game.ts\". \"\" clears it. One of rulesFile / realtimeFile." },
              ai: {
                type: "object",
                description: "Rules mode: seats the host fills with AI. names = what they are called; model = an exact catalog model id (default: a cheap one), also used for the rules' game-master `ai` calls; maxTokens = how long an AI seat's reply may be (default 300, enough for a move; raise it, up to 8192, for AI seats that talk at the table). The host pays for AI moves, or the table splits them when the host picks splitting.",
                properties: { names: { type: "array", items: { type: "string" } }, model: { type: "string" }, maxTokens: { type: "number" } },
              },
            },
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_worldbook",
      description:
        "Create or update a worldbook, shown to the creator as a 情境 (situation). When the creator asks for a 情境 / situation / 副本 (a place, chapter or mode that applies only at certain times, \"玩家说到阁楼时进入\"), make one with its activation and put its entries in it, not a single keyword entry in Core. It holds entries, variables, behaviors and openings (each written with worldbookId). While it is off, its entries leave the prompt, its variables leave <game-state> (values kept) and its behaviors never fire, so one activation rule gates the whole mechanic. Use one per country/route/chapter/system; anything without a worldbookId is in the always-on Core (never create a worldbook for Core). With a `station` it is also an AI (see station and host). An existing id updates only the fields given. The lore skill (\"Modules — one card, many worlds\") explains the two-layer gating.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Kebab-case worldbook ID, referenced by entry.worldbookId." },
          name: { type: "string" },
          note: {
            type: "string",
            description:
              "Its sticky note (便签), shared between the creator and you: what this situation is and the intent around it ('D级副本，通关后context要wipe，只留结算', 'TODO: 还缺结算行为'). Read the notes in your snapshot before editing; write or update one when the creator explains a situation's intent or asks you to note something ('把这个记在便签上'), and keep it current when your edits change what it is. Short working prose in the creator's language. \"\" removes it. Notes never reach the play prompt, so no lore or player-facing text here.",
          },
          enabled: { type: "boolean", description: "Master switch (default true). false = never on, whatever the activation." },
          frontendFile: {
            type: "string",
            description:
              "The interface file that is this situation's scene, shown while it is on (e.g. 'scenes/mine.tsx'). A label only: the entry file must route to that scene itself (usually by the variable the activation reads), so setting this never changes play. \"\" unsets it.",
          },
          host: {
            type: "string",
            description:
              "Only with a station: where this AI lives (how the creator adds an AI now). \"card\" = on the card; a narrator there answers after the card's own narrator while the card is the room (two voices = a group chat), not while a situation with its own AIs has taken over. A situation's id = in play while that situation is on; narrators living there answer the player one after another instead of the card's narrator (one = it takes over there; two or more = a group chat). \"unplaced\" = off. With a host its own activation is ignored; give it {mode:'always'}. Omit it for a situation that is itself an AI and switches on by its own activation. \"\" removes it. A card may have any number of AIs.",
          },
          narratorHere: {
            type: "boolean",
            description: "On a situation whose AIs answer the player: true keeps the card's own narrator talking there too, first, as one more voice.",
          },
          station: {
            type: "object",
            description:
              "模块总控: makes this worldbook an AI. Omit for the normal case, a situation that only adds its entries and variables to whoever is narrating. Set it when the card needs more AIs: a narrator per dungeon that knows only its own context, a second voice in a group chat, background AIs that brief others or act on their own, an AI the card's screen calls. Background AIs (worker kind) never run before or during the story reply: trigger-based ones run after the reply is saved, quiet ones after N idle seconds, ui ones when the screen calls them. Every AI run is billed to the player. null turns it back into a plain situation.",
            properties: {
              kind: {
                type: "string",
                enum: ["narrator", "worker", "custom"],
                description:
                  "narrator = an AI that answers the player's message as part of the reply (its own model request, its own inputs). Without a host it answers while its situation is on, in place of the card's narrator; if several such situations are on, the first by order answers. With a host it is one more voice where it lives (see host). worker = a background AI, never part of the reply: it runs on its trigger (see trigger). Its notes become context other AIs can read, and with output fields it can set variables (see output); quiet and ui workers may also add a line to the story. A '总结模块/史官' is a worker. custom = a slot the creator declared for the card's code to implement (api.ai.complete); the server never runs it, and only name, model, temperature and maxTokens are kept.",
              },
              model: {
                type: "string",
                description:
                  "The model this AI requests; any AI on the card, background ones included, may name its own. Omit it unless the job needs a specific model. An exact id from Yumina's model catalog; an unknown id is refused. A request, never forced: a player whose plan cannot run it gets a fallback (a narrator the player's own model, a background AI the default summary model), and the write result says when the model is above the free plan. Without it a narrator follows the player's model and a background AI the session's summary model. The player pays for the runs either way.",
              },
              inputs: {
                type: "array",
                description:
                  "Context from other situations fed into this AI, in order (the wires the creator sees on the canvas). Omit or [] for one that knows only its own situation. Ignored by a worker with trigger { on: \"ui\" } (it sees what `sees` gives it) or { on: \"quiet\" } (it reads the story itself); do not wire those.",
                items: {
                  type: "object",
                  properties: {
                    kind: {
                      type: "string",
                      enum: ["memory", "worker", "variables", "transcript"],
                      description:
                        "memory = the source situation's archived past runs (cheap, the usual choice). worker = a worker's written notes. variables = the source situation's variables and their values. transcript = the source situation's raw messages (expensive; needs limit, max 40).",
                    },
                    from: { type: "string", description: "Source module id. Only kind 'variables' may use \"core\" for the card's own variables." },
                    as: {
                      type: "string",
                      enum: ["history", "lore"],
                      description:
                        "history (default) = the protagonist lived this. lore = an archive or hearsay ABOUT it. A chronicler's briefing to a stranger is usually lore; carrying your own memories from dungeon 1 into dungeon 2 is history.",
                    },
                    limit: { type: "number", description: "Most-recent N items (memory/worker: default 5, max 20; transcript: required, max 40)." },
                  },
                  required: ["kind", "from"],
                },
              },
              onClose: {
                type: "string",
                enum: ["archive", "keep"],
                description:
                  "narrator only. archive (default) = when the situation turns off, its span leaves the AI's context and becomes one generated summary while the player's transcript keeps every word; turning on again starts a clean run (副本模式). keep = the span stays in context.",
              },
              archivePrompt: {
                type: "string",
                description: "Extra instruction for the archive summariser, in the card's language ('务必记录死因、拿到的线索和欠下的人情').",
              },
              memoryPool: {
                type: "string",
                description:
                  "narrator only: which memory this AI shares. Omit for the card's own memory (the whole conversation). Every narrator naming the same pool remembers each other's runs and nothing spoken outside them: 'A and B share one memory, C and D another' is two names (e.g. 'pool-ab', 'pool-cd'). A name nobody else uses gives an AI that remembers only its own runs. Messages never leave the transcript; the card's own narrator still sees everything.",
              },
              trigger: {
                type: "object",
                description:
                  "worker only: when it runs. No trigger runs a worker before the story reply to steer it; what a worker writes reaches later turns. Omit and it never runs on its own. These four are checked once the reply is saved and run after it: { on: 'module-closed', from: '<situation id>' } (the usual one: a dungeon ends, this reads it and writes for the next situation); { on: 'turns', every: N }; { on: 'conditions', conditions: [...] } (when they become true); { on: 'after', from: '<situation id>' | 'core' | '*' } (after that situation's AI has answered, e.g. a recorder of one character's replies; 'core' = the card's own narrator; '*' = whichever AI answered, the usual pick for a judge that reads every reply). { on: 'quiet', seconds: N } (15–3600): while it is in play and nothing has happened for N seconds, it may add a line of narration and value directives to the story, or answer [silent]; use it for what the card says happens over time ('every moment you stay, the corrosion rises'). { on: 'ui' }: the player's screen calls it (a button whose step is run-ai, or api.callAi(id) in card code); its answer goes where `say` says.",
                properties: {
                  on: { type: "string", enum: ["module-closed", "conditions", "turns", "after", "quiet", "ui"] },
                  from: { type: "string", description: "For 'module-closed': the situation whose closing wakes it. For 'after': the situation whose AI's answer wakes it, 'core' for the card's own narrator, or '*' for whichever AI answered." },
                  every: { type: "number", description: "For 'turns': run every N turns (1-100)." },
                  seconds: { type: "number", description: "For 'quiet': seconds of nothing happening before it may speak (15-3600)." },
                  conditions: { type: "array", description: "For 'conditions': the same condition shape used everywhere else.", items: { type: "object" } },
                },
                required: ["on"],
              },
              task: {
                type: "string",
                description:
                  "worker only: its job, in the card's language. The situation's own entries are who it is; this is what it does ('把刚打完的这一轮压成三行，只留因果和人情'). A worker with no task never runs.",
              },
              name: {
                type: "string",
                description: "What the creator calls this AI on the canvas, in the card's language ('老板娘', '记录'). Display only; omit and the module's name stands in.",
              },
              sees: {
                type: "object",
                description: "What it is shown besides the card's always-sent lore and its own entries (mainly for an AI the card calls, trigger 'ui'; a worker the turn wakes uses only its lore and variables). { variables: [variable ids; a variable set's id stands for every variable in that set], history: N recent chat messages (0-60), ownThread: true to remember its own past calls and answers (one thread per AI: a phone contact, a character), lore: [lorebook ids] to hand it chosen lorebooks in place of the card's always-sent lore ('card' is the card's own, any other id a module's entries; [] is its own entries only; omit to keep the default), memories (called AI only): [{ id, limit? }] to hand it the last lines of memories the game writes to (update_settings memories with kind 'transcript'; limit 1-60, 20 when left out) }.",
              },
              addsTo: {
                type: "array",
                items: { type: "string" },
                description: "Called AI (trigger 'ui'): ids of memories the game writes to (update_settings memories with kind 'transcript') that its words are added to each time it answers, under its own name. Up to 8.",
              },
              writes: {
                type: "object",
                description: "Which variables this AI may change: { variables: [variable ids; a variable set's id stands for every variable in that set] }. Omit and the usual rules apply (aiAccess, when a variable is in play). With a list it may change only those, and still only the ones the usual rules allow; [] means none. A shopkeeper that may change only Coins: { variables: ['coins'] }. An output field routed to a variable outside the list is not written; the answer still returns it.",
              },
              pieces: {
                type: "array",
                items: { type: "object" },
                description: "Called AI (trigger 'ui'): prompt pieces added only while their conditions hold: [{ conditions: [same condition shape as everywhere], conditionLogic?: 'all'|'any', text: '好感度高时语气更亲近' }].",
              },
              output: {
                type: "array",
                items: { type: "object" },
                description: "The answer's fields, for a called AI (trigger 'ui') or a worker the turn wakes (turns, conditions, after, module-closed; its fields are written after the reply is saved). Omit for plain text. Each { name, type: 'text'|'number'|'choice'|'list', options?: [allowed answers, e.g. legal moves or items], min?, max?, hint?, to?: { kind: 'say' } (this field is the AI's spoken text, delivered where `say` points; a field route, not a kind of AI or worldbook) | { kind: 'variable', variableId, op?: 'set'|'add'|'push' } | { kind: 'event', name? } }. The runner asks for JSON, validates, retries, clamps numbers and rejects choices outside options.",
              },
              say: {
                type: "string",
                description: "Called AI (trigger 'ui'): where its words go: 'story' (a chat message, default), 'none' (only returned to the card), or a channel name the card's interface listens to with api.onAiOutput(channel, cb) (a phone thread, a forum, a bubble).",
              },
              onError: {
                type: "object",
                description: "Called AI (trigger 'ui'): { timeoutSec (1.5-120, fractions allowed, default 25: how long one try may take), retries (0-3; default 1, or 0 when timeoutSec is under 5), fallback: [lines, one picked at random when every try failed], randomChoice?: true (when every try failed, answer a random allowed option per choice field, so an AI opponent always makes a legal move), fallbackModel?: \"player\" (when its own model cannot serve, try once on the model the player's AIs use; only useful with a pinned model) }.",
              },
              cooldownSec: { type: "number", description: "Called AI (trigger 'ui'): seconds before it may be called again." },
              maxTokens: { type: "number", description: "Background AIs only (worker/quiet/ui): most tokens one answer may take, a whole number 50–4000 (default 800–900). Omit unless its answers get cut off. Never on a narrator: it answers with the player's own reply length." },
              temperature: { type: "number", description: "Background AIs only (worker/quiet/ui): sampling temperature 0–1.5 (default 0.2, steady). Omit it for bookkeeping, judging and summaries; raise it (0.7–1.0) only for an AI whose job is varied prose, e.g. a quiet narrator's ambient lines. Never on a narrator: it answers with the player's own settings." },
            },
            required: ["kind"],
          },
          order: { type: "number", description: "Sort order in the editor (default 0)." },
          color: { type: "string", description: "Optional editor color tag (hex or token)." },
          activation: {
            type: "object",
            description:
              "When this book is online. Five modes: 'always' (always on, like Core); 'conditions' (online while variable conditions pass, e.g. route=='mayu'); 'greeting' (online only when the player started on one of the listed openings); 'keywords' (switched on when the player says one of the words, and it stays on: a door, e.g. a dungeon entered by saying 「传送·医院」; exclusive:true closes the other exclusive keyword books when this one opens, which is how 'walk out of dungeon A into dungeon B' works); 'manual' (no rule; the card's interface or a behavior effect on '@worldbooks.on.<id>' turns it on and off).",
            properties: {
              mode: { type: "string", enum: ["always", "conditions", "greeting", "keywords", "manual"] },
              keywords: { type: "array", items: { type: "string" }, description: "For mode 'keywords': the words that open this book." },
              exclusive: { type: "boolean", description: "For mode 'keywords': opening this book closes the other exclusive keyword books." },
              leaveKeywords: { type: "array", items: { type: "string" }, description: "For mode 'keywords': words that close this book again when the player says them while inside (e.g. 后仓 → ['回店里','出去']). Give a way out whenever the player can walk back." },
              conditions: { type: "array", items: { type: "object", properties: { variableId: { type: "string" }, operator: { type: "string" }, value: {}, valueRef: { type: "string", description: "Compare with another variable's current value (its id or dot-path) instead of the literal value." } } }, description: "For mode 'conditions'." },
              conditionLogic: { type: "string", enum: ["all", "any"] },
              greetingIds: { type: "array", items: { type: "string" }, description: "For mode 'greeting': the greeting (opening) entry IDs that activate this book." },
            },
          },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_lore_binding",
      description:
        "Bind a frontend lore control to an entry: while a <LoreSlot id=slotId> / <LoreButton slotId=...> in the rootComponent TSX is active (mounted/toggled by the PLAYER), the bound entry becomes eligible for AI injection. Use for player-controlled lore (a \"show advanced rules\" toggle, a codex chip). Write the <LoreButton>/<LoreSlot> in TSX via write_custom_ui (see front-ui skill); this tool wires the slotId → entryId binding. Upserts by slotId.",
      parameters: {
        type: "object",
        properties: {
          slotId: { type: "string", description: "Slot id used in the TSX (<LoreSlot id> / <LoreButton slotId>). This is the binding key." },
          entryId: { type: "string", description: "ID of the entry that activates when this slot is active." },
          conditions: { type: "array", items: { type: "object", properties: { variableId: { type: "string" }, operator: { type: "string" }, value: {}, valueRef: { type: "string", description: "Compare with another variable's current value (its id or dot-path) instead of the literal value." } } }, description: "Optional extra state conditions that must ALSO pass for the binding to activate." },
          conditionLogic: { type: "string", enum: ["all", "any"] },
        },
        required: ["slotId", "entryId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "sketch_concept",
      description:
        "Lay an idea out on the canvas's 构思区 as a concept board, instead of explaining it in paragraphs. Free and instant; changes nothing in the card itself (boards never reach play). Kinds: sparks = brainstorming around the creator's idea (seed = their idea in their words; 4–12 sparks, each one short line that grows it a different way, under 30 characters, with tag = its angle in a word or two like 反转/玩家/某一夜/秘密; keep sparks the creator lit or wrote, with their liked/mine flags, when you replace the board). Never a set of options to choose from; loop = what happens in one turn (3–6 short steps in order, looping back) and the values that change (name, level 0–100); cast = who is who (people with a short line, player:true for the player, entryId when it is a card character; links between names with a short label and tone warm/cold/unknown); screen = a wireframe of what the player sees (device phone/desktop; regions with area top/main/side/bottom, kind bar/chat/panel/buttons/image/list/map/input, a label and up to 6 items; up to 4 short notes); mood = colors (hex + 1-word name), up to 6 words, a type sample and feel serif/sans/display/hand, up to 4 @asset pictures. Write every label short, in the creator's language: a board is read at a glance (a step or a name about 2–6 characters, a note or a person's line under 12, a fact value under 12, a direction's line one sentence; at most 5 people on a cast board). Pass id to replace a board you made before (ids are listed in CONCEPT BOARDS in your context); remove:true deletes it. Your chat reply then stays one or two sentences pointing at the board.",
      parameters: {
        type: "object",
        properties: {
          kind: { type: "string", enum: ["sparks", "loop", "cast", "screen", "mood"] },
          id: { type: "string", description: "An existing board's id to replace or remove. Omit for a new board." },
          title: { type: "string", description: "A few words, e.g. '雨夜书店' or '一回合'." },
          about: { type: "array", maxItems: 10, items: { type: "string" }, description: "Canvas ids it is about, e.g. entry:<id> of a character." },
          remove: { type: "boolean" },
          data: { type: "object", description: "sparks: {seed,sparks:[{id,text,tag,liked?,mine?}]} · loop: {steps:[{label,note?}],values:[{name,level?}]} · cast: {people:[{name,line?,player?,entryId?,image?}],links:[{a,b,label?,tone?}]} · screen: {device,regions:[{area,kind,label,items?}],notes?} · mood: {colors:[{hex,name?}],words?,typeSample?,typeFeel?,images?}" },
        },
        required: ["kind"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_note",
      description:
        "A sticky note on the canvas, stuck to one thing: the creator's and your shared notes about the card. Notes never reach the play prompt. `on` is what it is stuck to, as the canvas names it: an AI row 'ai:<key>' ('ai:code:<file>:<line>' for an AI call in the interface code, 'ai:voice:<file>:<line>' for a live voice, 'ai:<worldbookId>', 'ai:narrator'), an entry 'entry:<id>', a variable 'var:<id>', a behavior 'reaction:<id>'. Replaces the text of the note stuck to exactly that, or makes one; text \"\" removes it. Use it when the creator asks you to explain or annotate something on the board, e.g. what an AI call in the code does. Write one or two plain sentences in the creator's language.",
      parameters: {
        type: "object",
        properties: {
          on: { type: "string", description: "What the note is stuck to, e.g. 'ai:code:index.tsx:5166' or 'var:hp'." },
          text: { type: "string", description: "The note, one or two plain sentences. \"\" removes it." },
        },
        required: ["on", "text"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_entities",
      description:
        "Delete entities by id; each id is looked up across all types (entries, variables, behaviors, rules, interface files, audio, scene images, worldbooks, lore bindings). It applies at once like every write, so delete only what the creator asked to remove.",
      parameters: {
        type: "object",
        properties: {
          ids: {
            type: "array",
            items: { type: "string" },
            description: "Entity IDs to delete.",
          },
        },
        required: ["ids"],
      },
    },
  },
];

// ── Control Tools (yield to user) ──
// Control tools don't read or mutate the world — they change run flow.
// `ask_user` ends the run in "awaiting_user" status so the user can reply.

const CONTROL_TOOLS: ToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "playtest",
      description:
        "Play the card yourself, the way a player does, to check that what you built works and reads well. Give 1-10 moves: exactly what a player would type, in the card's language. Each move goes through the real game (the card's own model replies, variables change, behaviors fire, lore is pulled in) in a fresh throwaway session that starts from the card's opening, and the creator watches it live in the playtest panel. You get back every reply with its variable changes, behaviors fired, notifications and lore used. Every move is billed to the creator like a player's turn. Inside a job the creator started, play before you finish; otherwise ask first in one line (how many moves, and that each costs a turn) unless the creator asked you to play. To check behaviors alone use simulate_behaviors, which is free. If a turn shows a problem, fix it and play again. A behavior's own code (its code field) does not run in this session either, so what it would change never shows here; do not play again to test it. You can only type: buttons and screens in the card's interface cannot be clicked here. A reply marked REFUSED means the story model declined to write it: do not play again on that model. Call it alone.",
      parameters: {
        type: "object",
        properties: {
          moves: {
            type: "array",
            items: { type: "string" },
            description: "1-10 player messages, in order, written as a real player would type them.",
          },
          model: {
            type: "string",
            description: "Optional: play with this model instead of the creator's play model, an exact id from the model list (e.g. \"z-ai/glm-4.6\"). Each move is billed like a player's turn on that model. Use it when the creator asks to test with a specific model, or when the play model refused.",
          },
          purpose: {
            type: "string",
            description: "What you are checking, in a few words in the creator's language (shown on the playtest panel).",
          },
        },
        required: ["moves"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "digest_source",
      description:
        "Read a whole source text attached to this card (a novel) and turn it into a canon reference (原著资料库): plot by arc with end-of-arc snapshots and entry points, character profiles with how they speak and when secrets are revealed, factions, world and terms, a timeline and a style guide, with quotes checked against the book, contradictions checked against it too. It is stored with the card as one more source, which you then read with read_source like the book itself. Use it when the creator wants a card built from a long book and the card has no digest of it yet (sources ending in ·原著资料库.md are digests). The first call does not run it: the platform shows the creator the time and cost; when they start it, call digest_source again and it runs (many minutes; progress shows in the panel). Call it alone. Afterwards, read the parts of the reference you need before writing, and search the book for details.",
      parameters: {
        type: "object",
        properties: {
          source_id: { type: "string", description: "The source to digest (id from the Source texts list)." },
        },
        required: ["source_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "make_live_character",
      description:
        "Turn one picture of a character (one the creator attached in this chat, or an image in their library) into a live character: it breathes, blinks, follows the pointer, talks with mouth shapes, shows expressions and reacts when touched, with hair that sways. Best with one character, front-facing, upper body or full figure, on a plain background. Two versions: lite (the default: about 15 minutes, usually 500-900 mushies; the head turns flat, no hands drawn on) and full (about 30 minutes, usually 1500-2500; the head turns in depth with the hair in locks, and arms the picture cuts off get hands). Both are charged for what they really use; the creator's first lite one is free (the quote says so). Before calling, offer the creator the choice in one short line (lite or full; which of the drawn expressions to give her: laugh, heart eyes, angry, sad, surprised; up to 12 expressions of their own, each a name and a few words) unless they already said; with no answer, lite with the default expressions. The first call does not run it: the platform shows the creator the time and cost; when they start it, call make_live_character again with the same picture, version, moves and custom, and it runs (progress shows in the panel). Call it alone. It returns the character as an @rig ref: put it on her character entry (write_entry portraitLive) and the card's chat shows her with her face following each reply, no interface code needed; a card with its own interface uses <RigCharacter pack='@rig:…'> instead. When you tell the creator about it, say what it makes; don't write this tool's name.",
      parameters: {
        type: "object",
        properties: {
          picture: { type: "string", description: "\"attached\" for the picture the creator attached to their message in this chat (the latest one), or an @asset:<id> ref of an image in their library. Never stand in a different picture from the library for one they attached." },
          name: { type: "string", description: "The character's name, for the file." },
          version: { type: "string", enum: ["lite", "full"], description: "lite (default): quicker and cheaper, the head turns flat. full: the head turns in depth, hands drawn on." },
          moves: {
            type: "array",
            items: { type: "string", enum: ["laugh", "heart", "angry", "sad", "surprised"] },
            description: "The drawn expressions she gets (each is drawn for her, so each adds a little time and cost). Left out: heart and surprised. The rest of her moves (happy, shy, wink, nod, sleepy…) always come.",
          },
          custom: {
            type: "array",
            maxItems: 12,
            items: {
              type: "object",
              properties: {
                name: { type: "string", description: "What cards call it, up to 24 characters (e.g. 坏笑)." },
                words: { type: "string", description: "The face to draw, up to 200 characters (e.g. one corner of the mouth lifted, eyes narrowed in a sly squint)." },
              },
              required: ["name", "words"],
            },
            description: "Up to 12 expressions of the creator's own.",
          },
          eyes_as_drawn: { type: "boolean", description: "Only after a refusal for eyes drawn shut (PICTURE_EYES_CLOSED) when her eyes are in fact open: go on with the picture as it is." },
          plan: {
            type: "array",
            items: { type: "string" },
            description: "2-4 short lines for the creator, in the creator's language: which picture, what they will get, where it will show in the card.",
          },
        },
        required: ["picture", "plan"],
      },
    },
  },
  editLiveCharacterTool("studio"),
  {
    type: "function",
    function: {
      name: "propose_job",
      description:
        "Before a BIG piece of work, say how you will do it and let the creator start it. Big means building something across several parts of the card (a new opening flow, a character roster, a system with variables + behaviors + interface, a whole new card). When what you build is something a player will feel, end the plan with playing it yourself (the playtest tool) and fixing what you find. NOT for a small edit (rewrite one entry, add one variable, change a colour): just do those. Call it alone, with 3-7 short plan lines in the creator's language, written for the creator (what they will get, not tool names). The platform adds the time and cost and shows Start; when the creator starts it you will get the go-ahead and should then do the whole job without stopping to ask.",
      parameters: {
        type: "object",
        properties: {
          plan: {
            type: "array",
            items: { type: "string" },
            description: "3-7 short lines, each one thing the creator will get, in the creator's language.",
          },
          steps: {
            type: "number",
            description: "How many working steps you expect (each roughly one round of writing), including any playtesting.",
          },
        },
        required: ["plan"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "ask_user",
      description:
        "Ask the creator a question and hand control back to them. Use it instead of ending your turn with a question in plain text, which leaves the run no way to pause for an answer. For decisions only a person can make (direction, scope, taste, confirming something destructive). Call it alone.",
      parameters: {
        type: "object",
        properties: {
          question: {
            type: "string",
            description: "The question to show the user. Include any options inline as a short list.",
          },
          rationale: {
            type: "string",
            description: "Optional one-line reason for asking instead of proceeding on your own.",
          },
        },
        required: ["question"],
      },
    },
  },
  generateImageTool(null),
  {
    type: "function",
    function: {
      name: "generate_images",
      description:
        "Prepare several separately described pictures for one creator confirmation: several characters, scenes, or requests like '10 women with different hair colors'. One item with its own English prompt per picture (separate pictures, not a collage or variations of one prompt). Nothing is generated or billed before the creator confirms. Default to the cheapest model that suits. Omit target to save to the asset library. For character portraits use an entry_portrait target on an existing entry, or first wire the interface once to the managed characterImages module and use component_image targets. Pictures that already exist are skipped. The server generates, saves and places the whole confirmed batch without calling you per picture. Call it alone and end the turn; never call generate_image over and over instead. At most 30 per batch; for more, ask how many go in the first batch rather than silently dropping some. Batches use the smart models below only; a platform base model (generate_image custom mode) draws one picture at a time.",
      parameters: {
        type: "object",
        properties: {
          purpose: { type: "string", description: "Brief batch label in the creator's language." },
          model: { type: "string", enum: IMAGE_TOOL_MODELS.map(model => model.id),
            description: IMAGE_TOOL_MODELS.map(model => model.line).join("\n") + `\nDefault ${SMART_IMAGE_MODEL}.` },
          modelReason: { type: "string", description: "Brief reason for the selected model in the creator's language." },
          aspectRatio: { type: "string", enum: [...IMAGE_TOOL_CAPABILITIES.aspectRatios] },
          resolution: { type: "string", enum: [...IMAGE_TOOL_CAPABILITIES.resolutions] },
          items: {
            type: "array", minItems: 1, maxItems: MAX_IMAGE_BATCH_ITEMS,
            items: {
              type: "object", properties: {
                id: { type: "string", description: "Unique stable ID using letters, digits, hyphens or underscores; at most 80 characters." },
                label: { type: "string", description: "Short name shown on the confirmation card, e.g. 'Red hair' or 'Alice'." },
                prompt: { type: "string", maxLength: 2000, description: "Complete visual description for THIS picture, with the intended variation explicitly specified." },
                target: { type: "object", properties: {
                  kind: { type: "string", enum: ["entry_portrait", "component_image"] },
                  entryId: { type: "string", description: "Existing character entry ID, for entry_portrait." },
                  key: { type: "string", description: "Existing key in _generated/character-images.tsx, for component_image." },
                }, required: ["kind"] },
              }, required: ["id", "label", "prompt"],
            },
          },
        },
        required: ["items"],
      },
    },
  },
  // The workbench's media tools: a card the creator presses the button on (agent.ts, answerPaidProposal).
  withPlacementArgs(runMediaToolDefinition("studio"), ALL_MEDIA_KINDS),
  // One clip, proposed the same way. The run re-describes it for the models this server has (offeredMediaTools).
  generateVideoTool(VIDEO_MODELS),
];

// ── Combined & Sets ──

export const STUDIO_TOOLS: ToolDefinition[] = [...READ_TOOLS, ...WRITE_TOOLS, ...CONTROL_TOOLS];

// save_brief (the advisor's, lib/studio-advisor.ts) auto-executes like a read: it writes no card data.
export const READ_TOOL_NAMES = new Set([...READ_TOOLS.map((t) => t.function.name), "save_brief"]);
// Note: load_skill is in READ_TOOLS (auto-executes) but NOT in WRITE_TOOLS
export const WRITE_TOOL_NAMES = new Set(WRITE_TOOLS.map((t) => t.function.name));
export const CONTROL_TOOL_NAMES = new Set(CONTROL_TOOLS.map((t) => t.function.name));
