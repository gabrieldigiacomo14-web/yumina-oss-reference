/**
 * Updating a language version with only what changed in the original.
 *
 * A card is cut into parts the creator would recognise: the title, the description, each entry, each
 * variable, each behaviour, each lore folder and situation, the opening and the main prompt when they are not
 * entries, the interface document, and each interface file. A translated version keeps, in its schema
 * (schema.translationSource), a fingerprint of every part of the original it was translated from, the way a
 * pack's listing keeps sourceHash (bundle-translations.ts). The next update compares fingerprints: only the
 * parts whose fingerprint changed are translated (and paid for); the others keep the text the version has
 * now, hand edits included. A part the original deleted is deleted; one it added is translated.
 *
 * The fingerprint lives in the schema, not on the row: it travels with the text it describes, so a held
 * update that is discarded takes its fingerprints with it.
 *
 * A version translated before fingerprints existed has none: its first update translates the whole card once
 * (as every update did before) and records them. Version history is not used to guess what it was made from:
 * nothing records which snapshot of the original a translation came from, so a guess could keep stale text.
 */
import { createHash } from "node:crypto";
import { uiDocOwnedFiles } from "./studio-tools/ui-doc-tools.js";
import { NEW_LIST_KINDS, PART_LISTS, fieldRule, partOfPath } from "./card-translate-fields.js";

export const TRANSLATION_SOURCE_KEY = "translationSource";
/**
 * 2: the record covers every text field of the card (card-translate-fields.ts): behaviours' notices, situations'
 * and AIs' instructions, track and picture notes, per-opening values, seat names. A record without it was made
 * when those were not translated: it has no fingerprint of them, so its next update translates them once.
 */
export const TRANSLATION_SOURCE_VERSION = 2;
/** Glossary terms kept with a version, so the next update names people and places the same way. */
const GLOSSARY_KEEP = 400;

export interface TranslationSource {
  /** The original's world id. */
  from: string;
  /** The language the version was translated into. */
  lang: string;
  /** Part key -> fingerprint of that part in the original, as translated. */
  parts: Record<string, string>;
  glossary?: Record<string, string>;
  /** State words this version renamed (card-translate-rename.ts): its updates rename them the same way. */
  renamed?: Record<string, string>;
  at: string;
  /** TRANSLATION_SOURCE_VERSION when the record was written; absent on records from before the field table. */
  v?: number;
}

export interface RowText { name: string; description: string | null; extendedDescription?: string | null; announcement?: string | null }
export interface VersionText { name: string; description: string; extendedDescription: string | null; announcement: string | null; schema: Record<string, any> }

/** An entry's and a variable's own text: the rest of them (switches, order, conditions) follows the original. */
const ENTRY_TEXT = ["name", "content", "keywords", "secondaryKeywords"] as const;
const ENTRY_KEEP = [...ENTRY_TEXT, "matchWholeWords"] as const;
const VAR_TEXT = ["name", "description", "behaviorRules", "defaultValue", "updateHints", "fields"] as const;

const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === "object" && !Array.isArray(x);

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (isObj(value)) return Object.fromEntries(Object.keys(value).sort().filter((k) => value[k] !== undefined).map((k) => [k, canonical(value[k])]));
  return value;
}
const fingerprint = (value: unknown) => createHash("sha256").update(JSON.stringify(canonical(value ?? null))).digest("hex").slice(0, 16);
const pick = (o: Record<string, any>, keys: readonly string[]) => Object.fromEntries(keys.map((k) => [k, o[k]]));

const keyOf = (kind: string) => (x: any, i: number) => (isObj(x) && typeof x.id === "string" && x.id ? `${kind}:${x.id}` : `${kind}#${i}`);
export const entryKey = keyOf("entry");
export const varKey = keyOf("var");
export const ruleKey = keyOf("rule");
export const folderKey = keyOf("folder");
export const bookKey = keyOf("book");
export const fileKey = (name: string) => `file:${name}`;
/** An opening's starting values are their own part: an entry's fingerprint stays what it was before they counted. */
export const presetKey = keyOf("preset");
const hasText = (x: unknown, depth = 0): boolean => typeof x === "string" ? !!x : !!x && typeof x === "object" && depth < 8 && Object.values(x).some((y) => hasText(y, depth + 1));
const hasPreset = (e: unknown) => isObj(e) && isObj(e.initialVariables) && hasText(e.initialVariables);

/** Interface files compiled from the document: they belong to the "ui" part, not to a file part. */
function docOwned(schema: Record<string, any>): Set<string> {
  return schema.uiDoc && schema.rootComponent?.generatedFrom === "uiDoc" ? uiDocOwnedFiles(schema as any) : new Set();
}
function fileText(f: unknown): string { return typeof f === "string" ? f : isObj(f) ? String(f.content ?? "") : ""; }
/** The opening is its own part only when it is not one of the entries. */
function greetingIsEntry(schema: Record<string, any>): boolean {
  const g = schema.settings?.greeting;
  return typeof g === "string" && list(schema.entries).some((e) => e?.role === "greeting" && e.content === g);
}

/** Every part of a card, with the value its fingerprint is taken from. */
export function cardParts(row: RowText, schema: Record<string, any>): Map<string, unknown> {
  const parts = new Map<string, unknown>();
  parts.set("title", row.name ?? "");
  parts.set("description", row.description ?? "");
  parts.set("extended", row.extendedDescription ?? "");
  parts.set("announcement", row.announcement ?? "");
  const settings = isObj(schema.settings) ? schema.settings : {};
  if (!greetingIsEntry(schema) && typeof settings.greeting === "string" && settings.greeting) parts.set("greeting", settings.greeting);
  if (typeof settings.systemPrompt === "string" && settings.systemPrompt) parts.set("systemPrompt", settings.systemPrompt);
  list(schema.entries).forEach((e, i) => { if (isObj(e)) parts.set(entryKey(e, i), pick(e, ENTRY_TEXT)); });
  list(schema.variables).forEach((v, i) => { if (isObj(v)) parts.set(varKey(v, i), pick(v, VAR_TEXT)); });
  list(schema.rules).forEach((r, i) => { if (isObj(r)) parts.set(ruleKey(r, i), r); });
  list(schema.entryFolders).forEach((f, i) => { if (isObj(f)) parts.set(folderKey(f, i), f); });
  list(schema.worldbooks).forEach((b, i) => { if (isObj(b)) parts.set(bookKey(b, i), b); });
  list(schema.entries).forEach((e, i) => { if (hasPreset(e)) parts.set(presetKey(e, i), e.initialVariables); });
  for (const kind of NEW_LIST_KINDS) list(schema[PART_LISTS[kind]!]).forEach((x, i) => { if (isObj(x)) parts.set(keyOf(kind)(x, i), x); });
  if (typeof settings.playerName === "string" && settings.playerName) parts.set("playerName", settings.playerName);
  if (isObj(settings.multiplayer)) parts.set("multiplayer", settings.multiplayer);
  if (typeof schema.rootComponent?.name === "string" && schema.rootComponent.name) parts.set("root", schema.rootComponent.name);
  if (isObj(schema.uiDoc)) parts.set("ui", schema.uiDoc);
  const owned = docOwned(schema);
  for (const [name, f] of Object.entries<any>(schema.rootComponent?.files ?? {})) if (!owned.has(name)) parts.set(fileKey(name), fileText(f));
  return parts;
}

export function partFingerprints(row: RowText, schema: Record<string, any>): Record<string, string> {
  return Object.fromEntries([...cardParts(row, schema)].map(([k, v]) => [k, fingerprint(v)]));
}

/** The part a translator unit key (card-translate.ts) belongs to. */
export function partOfUnit(unit: string, schema: Record<string, any>): string {
  if (unit === "meta.name") return "title";
  if (unit === "meta.description") return "description";
  if (unit === "meta.extended_description") return "extended";
  if (unit === "meta.announcement") return "announcement";
  if (unit === "settings.greeting") return "greeting";
  if (unit === "settings.systemPrompt") return "systemPrompt";
  if (unit.startsWith("ui.")) return "ui";
  // A text from the field table: its key is its path in the schema.
  if (unit.startsWith("x.")) {
    const path = unit.slice(2).split(".").map((s) => (/^\d+$/.test(s) ? Number(s) : s));
    return partOfPath(path, schema, fieldRule(path)) ?? unit;
  }
  const m = unit.match(/^(entry|var|rule|folder|book)\.(\d+)\./);
  if (m) {
    const i = Number(m[2]);
    const pool = m[1] === "entry" ? schema.entries : m[1] === "var" ? schema.variables : m[1] === "rule" ? schema.rules : m[1] === "folder" ? schema.entryFolders : schema.worldbooks;
    return keyOf(m[1]!)(list(pool)[i], i);
  }
  return unit;
}

/** The fingerprints a version carries, if they were made from this original into this language. */
export function storedSource(schema: unknown, sourceWorldId: string, lang: string): TranslationSource | null {
  const s = isObj(schema) ? schema[TRANSLATION_SOURCE_KEY] : null;
  if (!isObj(s) || s.from !== sourceWorldId || s.lang !== lang || !isObj(s.parts)) return null;
  return s as TranslationSource;
}

export interface PartChanges {
  /** Parts to translate: changed since the last translation, or new. */
  changed: string[];
  added: string[];
  /** Parts the original no longer has: removed from the version too. */
  removed: string[];
  /** What the creator sees: one per changed, new or removed part. */
  total: number;
}

/** A part that is a single slot rather than an item in a list: if the version lost it, it is translated again. */
const isSlot = (k: string) => !/^[a-z]+[:#]/.test(k) || k.startsWith("file:");

/** True when the version has its own copy of the part (used for slots only). */
function versionHasSlot(version: VersionText, key: string): boolean {
  const s = version.schema ?? {};
  if (key === "title" || key === "description" || key === "extended" || key === "announcement") return true;
  if (key === "greeting") return typeof s.settings?.greeting === "string" && !!s.settings.greeting;
  if (key === "systemPrompt") return typeof s.settings?.systemPrompt === "string" && !!s.settings.systemPrompt;
  if (key === "ui") return isObj(s.uiDoc);
  if (key === "playerName") return typeof s.settings?.playerName === "string";
  if (key === "multiplayer") return isObj(s.settings?.multiplayer);
  if (key === "root") return typeof s.rootComponent?.name === "string";
  if (key.startsWith("file:")) return Object.prototype.hasOwnProperty.call(s.rootComponent?.files ?? {}, key.slice(5));
  return true;
}

export function diffParts(source: Record<string, string>, stored: Record<string, string>, version: VersionText): PartChanges {
  const changed: string[] = [], added: string[] = [], removed: string[] = [];
  for (const [k, hash] of Object.entries(source)) {
    if (!(k in stored)) added.push(k);
    else if (stored[k] !== hash) changed.push(k);
    else if (isSlot(k) && !versionHasSlot(version, k)) changed.push(k);
  }
  for (const k of Object.keys(stored)) if (!(k in source)) removed.push(k);
  return { changed: [...changed, ...added], added, removed, total: changed.length + added.length + removed.length };
}

/**
 * The updated version: the translator's output (the original's structure, the changed parts translated, the
 * rest still in the original's words), with every unchanged part taken back from the version as it is now.
 * An unchanged entry or variable keeps its text and follows the original's settings; an unchanged behaviour,
 * folder or situation is kept whole. A part only the version has (the creator added it there) stays.
 * A list item the creator deleted from the version stays deleted while the original's copy is unchanged.
 */
export function mergeUpdate(args: {
  out: VersionText;
  version: VersionText;
  translate: ReadonlySet<string>;
  stored: Record<string, string>;
  /** The record's version (TranslationSource.v). Below 2 it never listed the newer kinds of part. */
  storedVersion?: number;
}): VersionText {
  const { out, version, translate, stored } = args;
  const listsKnown = (args.storedVersion ?? 1) >= TRANSLATION_SOURCE_VERSION;
  const keep = (k: string) => !translate.has(k);
  const schema = JSON.parse(JSON.stringify(out.schema)) as Record<string, any>;
  const vs = version.schema ?? {};
  const outGreetingIsEntry = greetingIsEntry(out.schema);

  const mergeList = (field: string, keyFn: (x: any, i: number) => string, overlay: (src: any, mine: any) => any, keepOwn = true) => {
    const mineList = list(vs[field]);
    const mine = new Map(mineList.map((x, i) => [keyFn(x, i), x]));
    const sourceKeys = new Set<string>();
    const merged: any[] = [];
    list(schema[field]).forEach((x, i) => {
      const k = keyFn(x, i);
      sourceKeys.add(k);
      if (!keep(k)) { merged.push(x); return; }
      const m = mine.get(k);
      if (m !== undefined) merged.push(overlay(x, m));
    });
    // Added by the creator in this language only: never in the original, so never removed by it.
    if (keepOwn) mineList.forEach((x, i) => { const k = keyFn(x, i); if (!sourceKeys.has(k) && !(k in stored)) merged.push(x); });
    if (schema[field] !== undefined || merged.length) schema[field] = merged;
  };
  mergeList("entries", entryKey, (src, mine) => {
    const next = { ...src };
    for (const f of ENTRY_KEEP) { if (mine[f] === undefined) delete next[f]; else next[f] = mine[f]; }
    return next;
  });
  mergeList("variables", varKey, (src, mine) => {
    const next = { ...src };
    for (const f of VAR_TEXT) { if (mine[f] === undefined) delete next[f]; else next[f] = mine[f]; }
    return next;
  });
  mergeList("rules", ruleKey, (_src, mine) => mine);
  mergeList("entryFolders", folderKey, (_src, mine) => mine);
  mergeList("worldbooks", bookKey, (_src, mine) => mine);
  // The newer kinds of part: kept whole while the original's copy is unchanged. A record from before them cannot
  // tell an item the creator added here from one the original has since deleted, so there the list follows the original.
  for (const kind of NEW_LIST_KINDS) {
    const field = PART_LISTS[kind]!;
    if (Array.isArray(schema[field]) || Array.isArray(vs[field])) mergeList(field, keyOf(kind), (_src, mine) => mine, listsKnown);
  }
  // An opening's starting values, where the original's are unchanged.
  const mineEntries = new Map(list(vs.entries).map((e, i) => [presetKey(e, i), e]));
  list(schema.entries).forEach((e, i) => {
    const k = presetKey(e, i);
    const mine = mineEntries.get(k);
    if (keep(k) && k in stored && isObj(mine) && isObj(mine.initialVariables) && isObj(e)) e.initialVariables = mine.initialVariables;
  });

  schema.settings = isObj(schema.settings) ? schema.settings : {};
  if (outGreetingIsEntry) {
    const g = list(schema.entries).find((e) => e?.role === "greeting");
    if (g) schema.settings.greeting = g.content;
  } else if (keep("greeting") && "greeting" in stored && typeof vs.settings?.greeting === "string") {
    schema.settings.greeting = vs.settings.greeting;
  }
  if (keep("systemPrompt") && "systemPrompt" in stored && typeof vs.settings?.systemPrompt === "string") schema.settings.systemPrompt = vs.settings.systemPrompt;
  if (keep("playerName") && "playerName" in stored && typeof vs.settings?.playerName === "string") schema.settings.playerName = vs.settings.playerName;
  if (keep("multiplayer") && "multiplayer" in stored && isObj(vs.settings?.multiplayer)) schema.settings.multiplayer = vs.settings.multiplayer;
  if (keep("root") && "root" in stored && typeof vs.rootComponent?.name === "string" && isObj(schema.rootComponent)) schema.rootComponent.name = vs.rootComponent.name;

  // The interface: the document as one part, each script file as its own.
  const uiKept = keep("ui") && "ui" in stored && isObj(vs.uiDoc);
  if (uiKept) schema.uiDoc = vs.uiDoc;
  const files = schema.rootComponent?.files;
  if (isObj(files)) {
    const mineFiles: Record<string, unknown> = isObj(vs.rootComponent?.files) ? vs.rootComponent.files : {};
    const owned = docOwned(out.schema);
    let replaced = false;
    for (const name of Object.keys(files)) {
      const k = fileKey(name);
      const fromVersion = owned.has(name) ? uiKept : keep(k) && k in stored;
      if (fromVersion && name in mineFiles && fileText(mineFiles[name]) !== fileText(files[name])) { files[name] = mineFiles[name]; replaced = true; }
    }
    for (const [name, f] of Object.entries(mineFiles)) if (!(name in files) && !(fileKey(name) in stored) && !owned.has(name)) { files[name] = f; replaced = true; }
    // The precompiled bundle was built from other files now: the server compiles them again.
    if (replaced && schema.rootComponent.compiled) delete schema.rootComponent.compiled;
  }

  const name = keep("title") ? version.name : out.name;
  const description = keep("description") ? version.description : out.description;
  schema.name = name;
  schema.description = description;
  return {
    name, description, schema,
    extendedDescription: keep("extended") ? version.extendedDescription : out.extendedDescription,
    announcement: keep("announcement") ? version.announcement : out.announcement,
  };
}

/** What a version records about the original it now matches. Parts that came back untranslated are left out,
 *  so the next update tries them again. */
export function translationSourceFor(args: { from: string; lang: string; parts: Record<string, string>; untranslated: Iterable<string>; glossary?: Record<string, string>; renamed?: Record<string, string> }): TranslationSource {
  const parts = { ...args.parts };
  for (const k of args.untranslated) delete parts[k];
  const glossary = Object.fromEntries(Object.entries(args.glossary ?? {}).filter(([k, v]) => typeof v === "string" && k !== v).slice(0, GLOSSARY_KEEP));
  const renamed = Object.fromEntries(Object.entries(args.renamed ?? {}).filter(([k, v]) => typeof v === "string" && k !== v));
  return { from: args.from, lang: args.lang, parts, ...(Object.keys(glossary).length ? { glossary } : {}), ...(Object.keys(renamed).length ? { renamed } : {}), at: new Date().toISOString(), v: TRANSLATION_SOURCE_VERSION };
}
