/**
 * What every text field of a card is to the translator, in one table.
 *
 * The translator used to be a list of fields somebody had reported: each round added the one field in the report
 * (defaults, folder names, the chapter instruction of a rule) and the fields nobody had reported yet stayed in the
 * source language. This table is read by everything that has to agree about a field:
 *   - the translator (card-translate.ts) takes its extra texts from the rows marked "text" / "value" / "match";
 *   - the update of a language version (card-translate-parts.ts) asks which part of the card a path belongs to;
 *   - the leftover scan (card-translate-leftover.ts) asks, for every string still in the source language, whether
 *     it was meant to stay;
 *   - card-translate-fields.test.ts walks the engine's world schema and fails when a string field has no row, so a
 *     new schema field has to be classified before it ships.
 *
 * Paths are dot-separated; `*` is one segment (an array index or a record key), `a|b` is either name, and a trailing
 * `**` is everything below. The first matching row wins, so specific rows come before the catch-alls.
 */

export type FieldClass =
  /** Words a player or an AI reads: translated. */
  | "text"
  /** A value written into a variable: translated when it is a sentence, kept when it is a state the card checks. */
  | "value"
  /** Matched against what is written in the chat: forms in the target language are added. */
  | "match"
  /** Interface or behaviour code. */
  | "code"
  /** Compared or written by the card's logic: stays as written. */
  | "state"
  | "id" | "url"
  /** Only the creator sees it (canvas notes, editor tags), or it is derived. */
  | "private"
  /** Deprecated fields nothing reads any more. */
  | "legacy"
  /** Handled by its own module (the interface document). */
  | "special";

/** What the creator is told a leftover is in (translate dialog, `translate.field.*`). */
export type ProblemField = "title" | "description" | "opening" | "entry" | "variable" | "behavior" | "interface" | "situation" | "media" | "settings";

export interface FieldRule {
  path: string;
  cls: FieldClass;
  /** Translated by card-translate.ts's own code (entries, variables, rules, the document, files), not the table pass. */
  core?: boolean;
  /** The part kind the field belongs to (card-translate-parts.ts): a list kind, or a single slot. */
  part?: string;
  /** A player reads it (no glosses, no stray source words). */
  facing?: boolean;
  /** "name": kept when the card's code or data spells it as a quoted value. "word": only real words, not "User". */
  when?: "name" | "word";
  /** Instructions to an AI: state values and format markers in it are checked like an entry's. */
  prompt?: boolean;
  field?: ProblemField;
}

const T = (path: string, part: string, field: ProblemField, extra: Partial<FieldRule> = {}): FieldRule => ({ path, cls: "text", part, field, ...extra });
const C = (path: string, part: string, field: ProblemField, extra: Partial<FieldRule> = {}): FieldRule => ({ path, cls: "text", core: true, part, field, ...extra });
const K = (cls: FieldClass, ...paths: string[]): FieldRule[] => paths.map((path) => ({ path, cls }));

export const FIELD_TABLE: FieldRule[] = [
  // Seals and conditions look the same wherever they sit.
  ...K("id", "**.sealed.**"),
  ...K("state", "**.conditions.*.value", "**.conditions.*.value.**", "**.stopConditions.*.value", "**.stopConditions.*.value.**"),
  ...K("id", "**.conditions.*.variableId|valueRef", "**.stopConditions.*.variableId|valueRef", "**.activation.greetingIds.*"),

  // The card itself.
  C("name", "title", "title", { facing: true }),
  C("description", "description", "description", { facing: true }),
  ...K("id", "id", "version", "author", "systems.*", "customTagColors.*", "editorMode"),
  ...K("url", "avatar", "landscapeCover", "landscapeCoverPhone"),
  ...K("private", "customTags.*", "graphLayout.**", "translationSource.**"),

  // Entries.
  C("entries.*.name", "entry", "entry"),
  C("entries.*.content", "entry", "entry", { prompt: true }),
  { path: "entries.*.keywords|secondaryKeywords.*", cls: "match", core: true, part: "entry", field: "entry" },
  { path: "entries.*.initialVariables.*", cls: "value", part: "preset", field: "opening" },
  { path: "entries.*.initialVariables.*.**", cls: "value", part: "preset", field: "opening" },
  ...K("private", "entries.*.tags.*"),
  ...K("id", "entries.*.id|folderId|presetId|pairId|worldbookId|voice", "entries.*.links.*.to", "entries.*.imageLora.modelId|trigger"),
  ...K("url", "entries.*.portrait|portraitLive", "entries.*.portraitVideo.idle|speaking"),
  C("entryFolders.*.name", "folder", "entry"),
  ...K("id", "entryFolders.*.id|worldbookId", "loreUiBindings.*.slotId|entryId"),

  // Variables.
  C("variables.*.name", "var", "variable", { facing: true }),
  C("variables.*.description|behaviorRules", "var", "variable", { prompt: true }),
  T("variables.*.updateHints", "var", "variable", { prompt: true }),
  { path: "variables.*.defaultValue", cls: "value", core: true, part: "var", field: "variable" },
  { path: "variables.*.defaultValue.**", cls: "value", core: true, part: "var", field: "variable" },
  // The default as the creator typed it (JSON text): dropped when the default itself is translated.
  ...K("private", "variables.*.defaultValueText"),
  ...K("state", "variables.*.options.*", "variables.*.formula"),
  T("variables.*.fields.*.label", "var", "variable", { facing: true }),
  T("variables.*.fields.*.description", "var", "variable"),
  ...K("id", "variables.*.fields.*.path", "variables.*.id|setId|worldbookId"),
  T("variableSets.*.name|note", "vset", "variable"),
  T("memories.*.name|note", "memory", "situation"),
  ...K("id", "variableSets.*.id", "memories.*.id"),

  // Behaviours: rules and reactions.
  C("rules.*.name|description", "rule", "behavior"),
  C("rules.*.actions.*.message", "rule", "behavior", { facing: true }),
  C("rules.*.actions.*.content", "rule", "behavior", { prompt: true }),
  { path: "rules.*.actions.*.value", cls: "value", part: "rule", field: "behavior" },
  { path: "rules.*.actions.*.value.**", cls: "value", part: "rule", field: "behavior" },
  { path: "rules.*.trigger.keywords|secondaryKeywords.*", cls: "match", part: "rule", field: "behavior" },
  ...K("id", "rules.*.id|worldbookId", "rules.*.actions.*.variableId|valueRef|directiveId|entryId|ruleId|trackId", "rules.*.trigger.variableId|actionId"),
  T("reactions.*.name|description", "reaction", "behavior"),
  T("reactions.*.elseMessage", "reaction", "behavior", { facing: true }),
  // What a reaction sends: a notice or a moment the player sees, a line the narrator is handed.
  T("reactions.*.then.*.event.message|title|text|label|caption", "reaction", "behavior", { facing: true }),
  T("reactions.*.then.*.event.content", "reaction", "behavior", { prompt: true }),
  ...K("state", "reactions.*.then.*.event.**"),
  { path: "reactions.*.then.*.value", cls: "value", part: "reaction", field: "behavior" },
  { path: "reactions.*.then.*.value.**", cls: "value", part: "reaction", field: "behavior" },
  { path: "reactions.*.then.*.valueRandom.candidates.*", cls: "value", part: "reaction", field: "behavior" },
  { path: "reactions.*.when.match.content.value", cls: "match", part: "reaction", field: "behavior" },
  { path: "reactions.*.when._legacyTrigger.keywords|secondaryKeywords.*", cls: "match", part: "reaction", field: "behavior" },
  ...K("state", "reactions.*.when.match.*.value"),
  // A custom behaviour's own script: its strings are values as often as words, so it stays as written.
  { path: "reactions.*.code", cls: "code", part: "reaction", field: "behavior" },
  ...K("id", "reactions.*.id|worldbookId", "reactions.*.when.eventType", "reactions.*.when._legacyTrigger.variableId|actionId",
    "reactions.*.then.*.path|valueRef", "reactions.*.then.*.valueRandom.candidatesVar|historyVar"),

  // Situations (worldbooks), their AIs, and the card's AI list.
  C("worldbooks.*.name", "book", "situation", { when: "name" }),
  C("worldbooks.*.description", "book", "situation"),
  T("worldbooks.*.note", "book", "situation"),
  T("worldbooks.*.runSummaryPrompt", "book", "situation", { prompt: true }),
  T("worldbooks.*.station.name", "book", "situation", { when: "name" }),
  T("worldbooks.*.station.task|archivePrompt", "book", "situation", { prompt: true }),
  T("worldbooks.*.station.takes", "book", "situation"),
  T("worldbooks.*.station.pieces.*.text", "book", "situation", { prompt: true }),
  T("worldbooks.*.station.output.*.hint", "book", "situation", { prompt: true }),
  T("worldbooks.*.station.onError.fallback.*", "book", "situation", { facing: true }),
  { path: "worldbooks.*.activation.keywords|leaveKeywords.*", cls: "match", part: "book", field: "situation" },
  ...K("state", "worldbooks.*.station.say", "worldbooks.*.station.output.*.options.*"),
  ...K("id", "worldbooks.*.id|host|color|frontendFile|sourceBundleId", "worldbooks.*.memorySubscriptions.*.sourceBookId",
    "worldbooks.*.station.makes|model|memoryPool", "worldbooks.*.station.addsTo.*", "worldbooks.*.station.inputs.*.from",
    "worldbooks.*.station.sees.**", "worldbooks.*.station.writes.**", "worldbooks.*.station.trigger.from",
    "worldbooks.*.station.output.*.name", "worldbooks.*.station.output.*.to.**"),
  T("ais.*.name", "ai", "situation", { when: "name" }),
  T("ais.*.job", "ai", "situation", { prompt: true }),
  T("ais.*.takes", "ai", "situation"),
  T("ais.*.knows.memory.archiveNote", "ai", "situation", { prompt: true }),
  T("ais.*.knows.pieces.*.text", "ai", "situation", { prompt: true }),
  T("ais.*.returns.*.hint", "ai", "situation", { prompt: true }),
  T("ais.*.onFail.lines.*", "ai", "situation", { facing: true }),
  ...K("state", "ais.*.**"),

  // Sound and pictures.
  T("audioTracks.*.name", "audio", "media", { facing: true }),
  T("audioTracks.*.aiNote", "audio", "media", { prompt: true }),
  T("sceneImages.*.name", "scene", "media"),
  T("sceneImages.*.scene", "scene", "media", { prompt: true }),
  T("sceneImages.*.hint", "scene", "media", { facing: true }),
  T("backgrounds.*.name", "bg", "media"),
  T("backgrounds.*.scene", "bg", "media", { prompt: true }),
  T("conditionalBGM.*.name", "cbgm", "media"),
  { path: "conditionalBGM.*.keywords.*", cls: "match", part: "cbgm", field: "media" },
  ...K("id", "audioTracks.*.id", "sceneImages.*.id", "sceneImages.*.greetingIds.*", "backgrounds.*.id", "backgrounds.*.greetingIds.*",
    "bgmPlaylist.tracks.*", "conditionalBGM.*.id|targetTrackId|fallback"),
  ...K("url", "audioTracks.*.url", "sceneImages.*.url", "backgrounds.*.url"),

  // The interface.
  { path: "rootComponent.files.*", cls: "code", core: true, part: "file", field: "interface" },
  T("rootComponent.name", "root", "interface"),
  ...K("private", "rootComponent.compiled.**"),
  ...K("id", "rootComponent.id|entryFile|updatedAt|assetLoading|generatedFrom"),
  { path: "uiDoc.**", cls: "special", core: true, part: "ui", field: "interface" },
  T("components.*.name", "comp", "interface", { facing: true }),
  { path: "components.*.config.html|css|js", cls: "code", part: "comp", field: "interface" },
  ...K("url", "components.*.config.htmlUrl|cssUrl|jsUrl|url|fallbackUrl"),
  // A text-display's format is a pattern the panel fills in ("{value} / 100"): its braces are code.
  ...K("state", "components.*.config.format"),
  ...K("id", "components.*.id", "components.*.config.**"),
  // Pre-v20 interface code and its labels: read only by a card that has no root component yet.
  ...K("code", "customUI.*.tsxCode"),
  ...K("private", "customUI.*.name|description"),
  ...K("id", "customUI.*.id|updatedAt"),
  T("replyRules.*.name", "reply", "behavior"),
  ...K("state", "replyRules.*.match.pattern"),
  ...K("id", "replyRules.*.id", "replyRules.*.match.tag", "replyRules.*.to.**"),

  // Settings.
  C("settings.greeting", "greeting", "opening", { facing: true, prompt: true }),
  C("settings.systemPrompt", "systemPrompt", "entry", { prompt: true }),
  T("settings.playerName", "playerName", "settings", { facing: true, when: "word" }),
  T("settings.multiplayer.roles.*.name", "multiplayer", "settings", { facing: true, when: "name" }),
  T("settings.multiplayer.roles.*.note", "multiplayer", "settings", { facing: true }),
  T("settings.multiplayer.ai.names.*", "multiplayer", "settings", { facing: true, when: "name" }),
  ...K("id", "settings.multiplayer.**", "settings.narratorVoice|recommendedModel|illustrationBase", "settings.illustrationLora.**"),

  // A game the card embeds describes itself to the canvas; nothing in play reads these words.
  ...K("private", "game.**"),
  // Deprecated, read by nothing that plays a card.
  ...K("legacy", "characters.**", "lorebookEntries.**", "scenes.**", "uiBlueprint.**"),
];

/** Keys cards carry that the schema does not list and nothing reads (left by imports and old versions). */
export const UNREAD_KEYS = new Set(["firstMessages", "first_mes", "greeting", "messageRenderer", "customComponents", "installedBundles", "systemProfile", "multiplayerSettings", "language", "updatedAt"]);

/** Part kinds that are lists of items in the schema: kind -> the schema array. */
export const PART_LISTS: Record<string, string> = {
  entry: "entries", var: "variables", rule: "rules", folder: "entryFolders", book: "worldbooks",
  reaction: "reactions", audio: "audioTracks", scene: "sceneImages", bg: "backgrounds", cbgm: "conditionalBGM",
  comp: "components", reply: "replyRules", vset: "variableSets", memory: "memories", ai: "ais",
};
/** The list kinds added with this table (a version translated before it has no fingerprint of them). */
export const NEW_LIST_KINDS = ["reaction", "audio", "scene", "bg", "cbgm", "comp", "reply", "vset", "memory", "ai"] as const;
/** Single slots added with this table. */
export const NEW_SLOTS = ["playerName", "multiplayer", "root"] as const;

export type Path = Array<string | number>;
interface Compiled { rule: FieldRule; segs: Array<string[] | "*" | "**"> }
const compiled: Compiled[] = FIELD_TABLE.map((rule) => ({
  rule,
  segs: rule.path.split(".").map((s) => (s === "*" || s === "**" ? s : s.split("|"))),
}));

function matches(segs: Compiled["segs"], path: Path, si = 0, pi = 0): boolean {
  for (; si < segs.length; si++, pi++) {
    const s = segs[si]!;
    if (s === "**") {
      if (si === segs.length - 1) return true;
      for (let skip = pi; skip <= path.length; skip++) if (matches(segs, path, si + 1, skip)) return true;
      return false;
    }
    if (pi >= path.length) return false;
    if (s !== "*" && !s.includes(String(path[pi]))) return false;
  }
  return pi === path.length;
}

/** The row for a path, or null when the table does not know the field. */
export function fieldRule(path: Path): FieldRule | null {
  for (const c of compiled) if (matches(c.segs, path)) return c.rule;
  return null;
}
/** Does a row cover everything below `path` (used by the schema test for open-ended fields)? */
export function coversBelow(path: Path): boolean {
  return fieldRule([...path, "\u0000any"]) !== null;
}

const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === "object" && !Array.isArray(x);
const itemKey = (kind: string, item: unknown, i: number) => (isObj(item) && typeof item.id === "string" && item.id ? `${kind}:${item.id}` : `${kind}#${i}`);

/** The part (card-translate-parts.ts key) a schema path belongs to, or null for a path no part holds. */
export function partOfPath(path: Path, schema: Record<string, any>, rule: FieldRule | null = fieldRule(path)): string | null {
  const kind = rule?.part;
  if (!kind) return null;
  if (kind === "file") return `file:${String(path[2] ?? "")}`;
  if (kind === "preset") return itemKey("preset", schema.entries?.[path[1] as number], Number(path[1]));
  const list = PART_LISTS[kind];
  if (list) return itemKey(kind, schema[list]?.[path[1] as number], Number(path[1]));
  return kind;
}

export interface Leaf { path: Path; text: string; rule: FieldRule | null }
/** Subtrees walked by their own code, not leaf by leaf. */
const OWN_WALK = new Set(["uiDoc", "graphLayout", "translationSource"]);

/** Every string in the schema with its row. The interface document, the canvas and the record of the original are skipped. */
export function schemaLeaves(schema: Record<string, any>): Leaf[] {
  const out: Leaf[] = [];
  const walk = (node: unknown, path: Path, depth: number) => {
    if (typeof node === "string") { if (node) out.push({ path, text: node, rule: fieldRule(path) }); return; }
    if (depth > 24 || !node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach((x, i) => walk(x, [...path, i], depth + 1)); return; }
    for (const [k, v] of Object.entries(node)) {
      if (depth === 0 && OWN_WALK.has(k)) continue;
      walk(v, [...path, k], depth + 1);
    }
  };
  walk(schema, [], 0);
  return out;
}

// ---------------------------------------------------------------------------
// Scripts: which language a string is written in, as far as letters can say.

export type Lang = "en" | "zh" | "es" | "ko" | "id" | "ru";
export const scriptOf = (lang: Lang) => (lang === "zh" ? "cjk" : lang === "ko" ? "hangul" : lang === "ru" ? "cyrillic" : "latin");
const RUN: Record<string, RegExp> = { cjk: /[一-鿿]{2,}/g, hangul: /[가-힣]{2,}/g, cyrillic: /[Ѐ-ӿ]{3,}/g, latin: /[A-Za-zÀ-ÿ]{3,}/g };
const ANY: Record<string, RegExp> = { cjk: /[一-鿿]/, hangul: /[가-힣]/, cyrillic: /[Ѐ-ӿ]/, latin: /[A-Za-zÀ-ÿ]/ };
/** Runs of the language's script in a text (two Han or Hangul characters, three letters). */
export const scriptRuns = (lang: Lang, s: string): string[] => s.match(RUN[scriptOf(lang)]!) ?? [];
export const hasScript = (lang: Lang, s: string) => ANY[scriptOf(lang)]!.test(s);

/**
 * True for a text the card's code spells as a quoted value. A value an effect writes that the code quotes too may be
 * checked there through a constant (FIXED_IDENTITY = "…" compared later), so it is state wherever it stands.
 */
export function codeQuotes(schema: Record<string, any>): (text: string) => boolean {
  const files = schema.rootComponent?.files;
  const blob = [
    ...(isObj(files) ? Object.values(files).map((f) => (typeof f === "string" ? f : isObj(f) ? String(f.content ?? "") : "")) : []),
    ...schemaLeaves(schema).filter((l) => l.rule?.cls === "code" && l.path[0] !== "rootComponent").map((l) => l.text),
  ].join("\n");
  return (text) => quotedIn(blob, text);
}
/** Is `text` written in `code` as a whole string (double, single or backtick quotes)? */
export function quotedIn(code: string, text: string): boolean {
  const t = text.trim();
  if (!t || !code) return false;
  const j = JSON.stringify(t).slice(1, -1);
  return code.includes(`"${j}"`) || code.includes(`'${t.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`) || code.includes("`" + j + "`");
}

/**
 * A value that reads as a sentence rather than a state: long, or punctuated. "吞噬消化" and "Safe House" are states a
 * rule sets and a panel shows; "【死亡结局已触发】玩家已精气耗尽……" is a note for the narrator.
 */
export function sentenceValue(x: unknown, lang: Lang): x is string {
  if (typeof x !== "string") return false;
  const t = x.trim();
  if (!t || /^(?:@asset:|https?:|data:|\/|\[|\{)/.test(t)) return false;
  if (lang === "zh") return /[一-鿿]/.test(t) && (t.length >= 12 || (t.length >= 6 && /[，。！？；：、…]/.test(t)));
  if (lang === "ko") return /[가-힣]/.test(t) && (t.length >= 16 || (/\s/.test(t) && /[.!?…,]/.test(t)));
  const letters = lang === "ru" ? "[Ѐ-ӿ]" : "[A-Za-zÀ-ÿ]";
  return new RegExp(`${letters}{2,}(?:[^A-Za-zÀ-ÿЀ-ӿ]+${letters}{2,}){3,}`).test(t);
}
