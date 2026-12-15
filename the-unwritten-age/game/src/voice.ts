// The player's own words, weighed by a declared AI judge (DEC-0065; 04-systems/social-and-persuasion.md,
// ai-authority contract). The judge only reads: it is told who the other person is (in words, never
// numbers), what is happening, and what the player said, and it answers two checked fields: which
// approach the words take, and how well they fit this person and this moment. The engine turns that
// into a small, bounded change to the persuasion check; the dice and the rules still decide. With no
// AI, or when the AI fails or the player declines to spend, the check is made without it.
import type { World } from "../../uwe/src/world.ts";

export const JUDGE = "Hollin judge";
export const CHRONICLER = "Chronicler";

export const APPROACHES = ["plea", "reason", "promise", "threat", "shame", "kindness", "nonsense"] as const;
export type Approach = (typeof APPROACHES)[number];
export interface Words {
  approach: Approach;
  /** 0 to 20: how well the words suit this person and this moment */
  fit: number;
}

/** Which of the other person's traits each approach leans on; a threat works on the timid. */
const LEANS: Record<string, [string, number]> = {
  plea: ["mercy", 1],
  reason: ["patience", 1],
  promise: ["ambition", 1],
  threat: ["courage", -1],
  shame: ["fidelity", 1],
  kindness: ["generosity", 1],
};

/** Checked words, or null: anything else is treated as no words at all. */
export function checkWords(x: unknown): Words | null {
  const o = x as any;
  if (!o || typeof o !== "object" || !APPROACHES.includes(o.approach) || !Number.isInteger(o.fit) || o.fit < 0 || o.fit > 20) return null;
  return { approach: o.approach, fit: o.fit };
}

/** What the player's words add to a persuasion check: −15 to +15. */
export function wordsBonus(words: Words | null, traits: Record<string, number> | undefined): number {
  if (!words) return 0;
  if (words.approach === "nonsense") return -10;
  const [trait, sign] = LEANS[words.approach];
  const lean = Math.trunc((sign * (traits?.[trait] ?? 0)) / 12);
  return Math.max(-15, Math.min(15, words.fit - 10 + lean));
}

const TRAIT_WORDS: Record<string, [string, string]> = {
  courage: ["bold", "timid"],
  discipline: ["steady", "careless"],
  patience: ["patient", "quick-tempered"],
  ambition: ["ambitious", "content with little"],
  composure: ["calm", "easily rattled"],
  curiosity: ["curious", "incurious"],
  generosity: ["open-handed", "close-fisted"],
  candour: ["plain-spoken", "guarded"],
  mercy: ["soft-hearted", "hard"],
  fidelity: ["loyal", "fickle"],
};

/** The other person as the judge is told of them: a few plain words, never a number. */
export function describe(n: { name: string; traits?: Record<string, number>; trade?: string; rel?: { aff: number } }): string {
  const words: string[] = [];
  for (const [t, v] of Object.entries(n.traits ?? {})) if (Math.abs(v) >= 30 && TRAIT_WORDS[t]) words.push(TRAIT_WORDS[t][v > 0 ? 0 : 1]);
  const feel = (n.rel?.aff ?? 0) >= 20 ? "They like you." : (n.rel?.aff ?? 0) <= -20 ? "They dislike you." : "They hardly know you.";
  return `${n.name}${n.trade ? `, a ${n.trade}` : ""}. ${words.length ? "Known as " + words.join(", ") + "." : ""} ${feel}`.trim();
}

/** What the judge is handed. The player's words are capped so a wall of text buys nothing. */
export function judgeInput(w: World, n: any, situation: string, said: string): Record<string, string> {
  void w;
  return { person: describe(n), situation, said: said.slice(0, 400) };
}
