/**
 * A pack's listing in other languages, on the pack's own row (bundles.translations): one listing, so
 * downloads, likes and "used in" counts stay together, and each reader sees the text in their site
 * language when the pack has it.
 *
 * What is translated is what a reader sees of the pack: its name, its description (the About page)
 * and its settings form's labels, hints and choice names. Nothing that gets installed into a card
 * changes: settings are matched by field id and choice value, and an install always takes the
 * original (the download and version routes never read translations).
 *
 * Writing them (by hand, or Translate with AI) and their review: bundle-translate.ts.
 */
import { createHash } from "node:crypto";
import { MAX_BUNDLE_DESCRIPTION, MAX_BUNDLE_NAME } from "@yumina/shared";
import { hubLanguageChain, normalizeHubLanguage } from "./world-language.js";

/** The card translator's languages (card-translate.ts CARD_TRANSLATE_LANGS), kept here so readers of a
 *  listing don't load the translator. bundle-translate.ts checks the two stay the same. */
export const BUNDLE_TRANSLATE_LANGS = ["en", "zh", "es", "ko", "id", "ru"] as const;
export type BundleLang = (typeof BUNDLE_TRANSLATE_LANGS)[number];

export interface BundleSettingText { label?: string; hint?: string; options?: Record<string, string> }
export interface BundleTranslation {
  name: string;
  description: string;
  /** By settings field id; options by choice value. A field or choice missing here shows the original. */
  settings?: Record<string, BundleSettingText>;
  by: "ai" | "hand";
  /** sourceHash() of the original text it was made from: a later change to the original makes it outdated. */
  source: string;
  at: string;
}
export type BundleTranslations = Partial<Record<BundleLang, BundleTranslation>>;

const LABEL_MAX = 200;
const HINT_MAX = 1000;

export function isBundleLang(value: unknown): value is BundleLang {
  return typeof value === "string" && (BUNDLE_TRANSLATE_LANGS as readonly string[]).includes(value);
}

/** A stored language tag ("zh-Hant", "EN") as the translator's code, or null. */
export function bundleLangOf(value: string | null | undefined): BundleLang | null {
  const base = value?.trim().toLowerCase().split(/[-_]/)[0];
  return isBundleLang(base) ? base : null;
}

// ---------------------------------------------------------------------------
// the original's text

interface SettingSource { id: string; label: string; hint?: string; options?: Array<{ value: string; label: string }> }
export interface BundleSourceText { name: string; description: string; settings: SettingSource[] }

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** The settings form fields a reader sees, from pack content (YuminaBundle.settings). */
function settingsOf(content: unknown): SettingSource[] {
  const list = isRecord(content) && Array.isArray(content.settings) ? content.settings : [];
  const out: SettingSource[] = [];
  for (const f of list) {
    if (!isRecord(f) || typeof f.id !== "string" || !f.id || typeof f.label !== "string") continue;
    const options = Array.isArray(f.options)
      ? f.options.filter((o): o is { value: string; label: string } => isRecord(o) && typeof o.value === "string" && typeof o.label === "string")
      : [];
    out.push({
      id: f.id, label: f.label,
      ...(typeof f.hint === "string" && f.hint.trim() ? { hint: f.hint } : {}),
      ...(options.length ? { options: options.map((o) => ({ value: o.value, label: o.label })) } : {}),
    });
  }
  return out;
}

export function bundleSourceText(row: { name: string; description: string | null; content: unknown }): BundleSourceText {
  return { name: row.name, description: row.description ?? "", settings: settingsOf(row.content) };
}

/** Which original a translation was made from (text only, in a stable order). */
export function sourceHash(src: BundleSourceText): string {
  return createHash("sha256").update(JSON.stringify([src.name, src.description, src.settings.map((s) => [s.id, s.label, s.hint ?? "", (s.options ?? []).map((o) => [o.value, o.label])])])).digest("hex").slice(0, 16);
}

/** Languages whose translation was made from text the original no longer has. */
export function outdatedLanguages(translations: BundleTranslations | null | undefined, src: BundleSourceText): BundleLang[] {
  const now = sourceHash(src);
  return (Object.entries(translations ?? {}) as Array<[BundleLang, BundleTranslation]>).filter(([, t]) => t.source !== now).map(([lang]) => lang);
}

export const textChars = (src: BundleSourceText) => src.name.length + src.description.length
  + src.settings.reduce((n, s) => n + s.label.length + (s.hint?.length ?? 0) + (s.options ?? []).reduce((m, o) => m + o.label.length, 0), 0);

// ---------------------------------------------------------------------------
// comparing and cleaning

/** The text of a set of translations, in a stable form: equal when a reader would see the same thing. */
function textKey(translations: BundleTranslations | null | undefined): string {
  const langs = Object.keys(translations ?? {}).sort() as BundleLang[];
  return JSON.stringify(langs.map((lang) => {
    const t = translations![lang]!;
    const settings = Object.keys(t.settings ?? {}).sort().map((id) => {
      const s = t.settings![id]!;
      return [id, s.label ?? "", s.hint ?? "", Object.keys(s.options ?? {}).sort().map((v) => [v, s.options![v]])];
    });
    return [lang, t.name, t.description, settings];
  }));
}
export const sameTranslations = (a: BundleTranslations | null | undefined, b: BundleTranslations | null | undefined) => textKey(a) === textKey(b);

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/**
 * One translation as written by hand or by the model, kept to the fields the original has.
 * Returns an error message when it can't be stored.
 */
export function cleanTranslation(input: unknown, src: BundleSourceText, meta: { by: "ai" | "hand"; at?: Date }): BundleTranslation | string {
  if (!isRecord(input)) return "A translation must be an object";
  const name = str(input.name, MAX_BUNDLE_NAME);
  if (!name) return "A translation needs a name";
  if (typeof input.description === "string" && input.description.length > MAX_BUNDLE_DESCRIPTION) return `Description must be ${MAX_BUNDLE_DESCRIPTION} characters or fewer`;
  const description = typeof input.description === "string" ? input.description.trim() : "";
  const settings: Record<string, BundleSettingText> = {};
  const given = isRecord(input.settings) ? input.settings : {};
  for (const field of src.settings) {
    const t = given[field.id];
    if (!isRecord(t)) continue;
    const out: BundleSettingText = {};
    const label = str(t.label, LABEL_MAX);
    if (label) out.label = label;
    const hint = field.hint ? str(t.hint, HINT_MAX) : "";
    if (hint) out.hint = hint;
    const options: Record<string, string> = {};
    const givenOptions = isRecord(t.options) ? t.options : {};
    for (const o of field.options ?? []) {
      const v = str(givenOptions[o.value], LABEL_MAX);
      if (v) options[o.value] = v;
    }
    if (Object.keys(options).length) out.options = options;
    if (Object.keys(out).length) settings[field.id] = out;
  }
  return {
    name, description,
    ...(Object.keys(settings).length ? { settings } : {}),
    by: meta.by, source: sourceHash(src), at: (meta.at ?? new Date()).toISOString(),
  };
}

/** Every translated text as plain lines, for a reviewer (the AI first look reads it with the pack). */
export function translationsText(translations: BundleTranslations | null | undefined): string {
  return (Object.entries(translations ?? {}) as Array<[string, BundleTranslation]>).map(([lang, t]) => [
    `[${lang}] ${t.name}`, t.description,
    ...Object.values(t.settings ?? {}).flatMap((x) => [x.label ?? "", x.hint ?? "", ...Object.values(x.options ?? {})]),
  ].filter(Boolean).join("\n")).join("\n\n");
}

// ---------------------------------------------------------------------------
// reading: the text in the reader's language

/** The translation a reader of `ui` gets: theirs, then the hub's fallback (English for id/ru), never one in the original's language. */
export function pickBundleTranslation(row: { language: string | null; translations?: BundleTranslations | null }, ui: string | null | undefined): { lang: BundleLang; t: BundleTranslation } | null {
  const reader = normalizeHubLanguage(ui);
  if (!reader) return null;
  const original = bundleLangOf(row.language);
  for (const lang of hubLanguageChain(reader)) {
    if (lang === original) return null;
    const t = isBundleLang(lang) ? row.translations?.[lang] : undefined;
    if (t) return { lang: lang as BundleLang, t };
  }
  return null;
}

/** Pack content with its settings form's labels in a translation (values, ids and paths untouched). */
function withTranslatedSettings(content: Record<string, unknown>, t: BundleTranslation): Record<string, unknown> {
  if (!t.settings || !Array.isArray(content.settings)) return content;
  return {
    ...content,
    settings: content.settings.map((f) => {
      if (!isRecord(f) || typeof f.id !== "string") return f;
      const s = t.settings![f.id];
      if (!s) return f;
      return {
        ...f,
        ...(s.label ? { label: s.label } : {}),
        ...(s.hint && typeof f.hint === "string" ? { hint: s.hint } : {}),
        ...(s.options && Array.isArray(f.options)
          ? { options: f.options.map((o) => (isRecord(o) && typeof o.value === "string" && s.options![o.value] ? { ...o, label: s.options![o.value] } : o)) }
          : {}),
      };
    }),
  };
}

/**
 * A pack row as a reader of `ui` sees it in a list or on its page: name, description and (when the row
 * carries content) settings labels in their language when the pack has it. `language` is then the
 * language shown and `originalLanguage` the pack's own. The stored translations never go out; only
 * which languages exist.
 */
export function localizeBundleRow<T extends { name: string; description: string | null; language: string | null; translations?: BundleTranslations | null; content?: unknown }>(
  row: T, ui: string | null | undefined,
): Omit<T, "translations"> & { translationLanguages: BundleLang[]; originalLanguage?: string | null } {
  const { translations, ...rest } = row;
  const translationLanguages = Object.keys(translations ?? {}).filter(isBundleLang);
  const picked = pickBundleTranslation(row, ui);
  if (!picked) return { ...rest, translationLanguages };
  return {
    ...rest,
    name: picked.t.name,
    description: picked.t.description || row.description,
    language: picked.lang,
    originalLanguage: row.language,
    ...(isRecord(row.content) ? { content: withTranslatedSettings(row.content, picked.t) } : {}),
    translationLanguages,
  };
}
