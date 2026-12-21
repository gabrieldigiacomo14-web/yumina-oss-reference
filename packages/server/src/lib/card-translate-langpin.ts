/**
 * Sentences a creator wrote to pin the reply language to the card's own language ("请用中文回复", "Always answer in
 * Chinese"). A translated card drops them so the player's language decides. A sentence that only mentions a language
 * ("a name in Chinese, English or numbers is fine", "她只会用中文回答") is not an instruction about the reply and stays.
 */
import type { Lang } from "./card-translate-fields.js";

const NAMES: Record<Lang, { cjk: string; latin: string }> = {
  zh: { cjk: "(?:简体|簡體|繁体|繁體)?(?:中文|汉语|漢語|华语|華語)(?:简体|簡體)?", latin: "(?:simplified\\s+|traditional\\s+)?(?:chinese|mandarin)" },
  en: { cjk: "(?:英文|英语|英語)", latin: "english" },
  ko: { cjk: "(?:韩语|韓語|韩文|韓文|한국어)", latin: "korean" },
  es: { cjk: "(?:西班牙语|西班牙語)", latin: "spanish" },
  ru: { cjk: "(?:俄语|俄語|俄文)", latin: "russian" },
  id: { cjk: "(?:印尼语|印尼語)", latin: "indonesian" },
};
const CJK_DO = "(?:回复|回覆|回答|输出|輸出|作答|书写|書寫|写作|寫作|叙述|敘述|撰写|撰寫|描写|描寫|创作|創作)";
const CJK_ASK = "(?:请|請|务必|務必|必须|必須|始终|始終|一律|全程|总是|總是|只用|仅用|僅用|永远|永遠|一定要)";
const LATIN_DO = "(?:reply|respond|answer|write|output|narrate)";

function pinRes(lang: Lang): RegExp[] {
  const n = NAMES[lang];
  return [
    // 请/务必/全程…用中文回复, or a sentence that is only that order ("用中文回复。")
    new RegExp(`(?:${CJK_ASK}[^。！？!?；;\\n]{0,4}|^[\\s\\-*•·\\d.、)）]*(?:你|AI)?(?:要|需|需要|应|應)?)(?:使用|用|以)${n.cjk}(?:来|來)?(?:进行|進行)?${CJK_DO}`),
    // 仅用中文叙述 / 只用简体中文回复
    new RegExp(`(?:仅用|僅用|只用|仅使用|僅使用|只使用|全程用|全程使用|一律用|一律使用|务必用|務必用|必须用|必須用)${n.cjk}(?:来|來)?(?:进行|進行)?${CJK_DO}`),
    // 回复语言：中文 / 输出语言为简体中文
    new RegExp(`(?:回复|回覆|输出|輸出|回答|叙述|敘述)(?:的)?(?:语言|語言)\\s*(?:[:：]|为|為|是|使用|用)\\s*${n.cjk}`),
    // 所有回复必须使用中文 / 回复一律用简体中文
    new RegExp(`(?:回复|回覆|回答|输出|輸出|叙述|敘述)(?:内容)?(?:请|請|必须|必須|须|須|一律|全部|均|都|一定)(?:要)?(?:使用|用|为|為|是)${n.cjk}`),
    new RegExp(`全程(?:使用|用)${n.cjk}`),
    // Always reply in Chinese. / Please write in Simplified Chinese. / You must respond in Chinese.
    new RegExp(`(?:^[\\s\\-*•·\\d.)]*|\\b(?:always|please|you\\s+(?:must|should)(?:\\s+always)?|all\\s+(?:your\\s+)?(?:replies|responses|output)\\s+(?:must|should)(?:\\s+be)?)\\s+)${LATIN_DO}\\w*(?:\\s+\\w+){0,3}?\\s+(?:only\\s+)?(?:in|using)\\s+${n.latin}\\b`, "i"),
    new RegExp(`\\b(?:output|response|reply|narration)\\s+language\\s*(?:[:：=]|is|should\\s+be|must\\s+be)\\s*${n.latin}\\b`, "i"),
  ];
}

/** Longest text looked at; a prompt past this is left as it is. */
export const LANGUAGE_PIN_MAX_TEXT = 100_000;
/** A pin is one short sentence: a longer one is not looked at. */
const MAX_SENTENCE = 400;
const END = new Set(["。", "！", "？", "!", "?", "；", ";"]);

/** Sentences with their end marks and the spaces and one line break after them, in one pass over the text. */
export function sentencesOf(text: string): string[] {
  const out: string[] = [];
  let start = 0, i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i]!;
    let end = -1;
    if (c === "\n") end = i + 1;
    else if (END.has(c)) { let j = i + 1; while (j < n && END.has(text[j]!)) j++; end = j; }
    else if (c === "." && (i + 1 === n || /\s/.test(text[i + 1]!))) end = i + 1;
    if (end < 0) { i++; continue; }
    if (c !== "\n") { while (end < n && (text[end] === " " || text[end] === "\t")) end++; if (end < n && text[end] === "\n") end++; }
    out.push(text.slice(start, end));
    start = i = end;
  }
  if (start < n) out.push(text.slice(start));
  return out;
}

/** `text` without the sentences that pin the reply to `lang`; the same string when there are none. */
export function stripLanguagePins(text: string, lang: Lang): string {
  if (!text || text.length > LANGUAGE_PIN_MAX_TEXT) return text;
  const res = pinRes(lang);
  let changed = false;
  const pinned = (t: string) => { const b = t.trim(); return !!b && b.length <= MAX_SENTENCE && res.some((re) => re.test(b)); };
  const kept: string[] = [];
  for (const p of sentencesOf(text)) {
    if (!pinned(p)) { kept.push(p); continue; }
    changed = true;
    // "- 仅用中文叙述，自然流畅、不暴露系统词条；" loses only its first clause when the rest is about something else.
    const clauses = p.split(/(?<=[，,])/);
    if (clauses.length > 1 && pinned(clauses[0]!) && !pinned(clauses.slice(1).join(""))) {
      const lead = /^[\s\-*•·\d.、)）]*/.exec(clauses[0]!)![0];
      kept.push(lead + clauses.slice(1).join("").trimStart());
    }
  }
  if (!changed) return text;
  // Tidied without regexes over the whole text: line ends trimmed, no more than one empty line in a row.
  const lines: string[] = [];
  let empty = 0;
  for (const line of kept.join("").split("\n")) {
    const l = line.trimEnd();
    if (!l) { if (++empty > 1 || !lines.length) continue; } else empty = 0;
    lines.push(l);
  }
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  return lines.join("\n").trimStart() + (text.endsWith("\n") && lines.length ? "\n" : "");
}
