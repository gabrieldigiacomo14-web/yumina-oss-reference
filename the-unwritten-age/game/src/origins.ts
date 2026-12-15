// The quick start (DEC-0061; character-progression.md §9): eight questions, one for each chapter of a
// childhood spent down the river before coming to Hollin. Each answer places three tokens (in
// childhood +2 to a skill and +1 to its first attribute, in youth +3 and +1) and gives one result:
// someone in Hollin who knew you or your people, a thing known, or a keepsake. Every route spends the
// same budget: 60 skill points and 24 attribute points over the base. "Decide for me" answers from
// the seed. The past is written; the emergent world starts on the first free day.
import { worldDraw } from "../../uwe/src/resolve.ts";
import type { World } from "../../uwe/src/world.ts";
import { SKILL_ATTRS } from "./character.ts";

export type Result = { rel: string; text: string } | { fact: string; stage: number } | { item: string; q: number };
export interface Answer {
  text: string;
  tokens: [string, string, string];
  gives: Result;
}
export interface Chapter {
  title: string;
  answers: [Answer, Answer, Answer, Answer];
}

export const ORIGIN_SKILLS = ["smithing", "foraging", "heat", "blades", "evasion", "persuasion"];

export const CHAPTERS: Chapter[] = [
  {
    title: "The year you were four, the river came into the houses. You:",
    answers: [
      { text: "were carried up the bank on your father's shoulders, and watched", tokens: ["foraging", "evasion", "foraging"], gives: { fact: "sign.storm", stage: 2 } },
      { text: "held the lamp for the woman who stitched the cut hands", tokens: ["heat", "persuasion", "foraging"], gives: { rel: "mira", text: "Mira of Withy End came down the river that spring to help; she remembers the child with the lamp" } },
      { text: "hid in the smithy loft, the only dry place", tokens: ["smithing", "smithing", "evasion"], gives: { fact: "mat.steel", stage: 2 } },
      { text: "were lost for a night and found in the reeds at dawn", tokens: ["evasion", "foraging", "evasion"], gives: { fact: "place.wallow", stage: 1 } },
    ],
  },
  {
    title: "When you were six, your mornings went to:",
    answers: [
      { text: "the eel traps with your mother", tokens: ["foraging", "foraging", "blades"], gives: { fact: "sp.fen-boar", stage: 2 } },
      { text: "the smith's bellows, for a crust", tokens: ["smithing", "smithing", "heat"], gives: { fact: "method.forging", stage: 2 } },
      { text: "the hearth-wife's fire, learning to coax it", tokens: ["heat", "heat", "foraging"], gives: { item: "phial", q: 2 } },
      { text: "the other children, mostly fighting them", tokens: ["blades", "evasion", "persuasion"], gives: { item: "hedge-knife", q: 3 } },
    ],
  },
  {
    title: "At eight, the thing you were best at was:",
    answers: [
      { text: "finding what others had dropped", tokens: ["foraging", "evasion", "foraging"], gives: { fact: "mat.flint", stage: 2 } },
      { text: "getting your own way", tokens: ["persuasion", "persuasion", "evasion"], gives: { fact: "custom.market-day", stage: 3 } },
      { text: "warming cold hands by holding them", tokens: ["heat", "heat", "persuasion"], gives: { fact: "law.tendency.wet", stage: 1 } },
      { text: "climbing, running, and not being caught", tokens: ["evasion", "evasion", "blades"], gives: { item: "cloak", q: 2 } },
    ],
  },
  {
    title: "The winter you were ten, sickness went through the hamlet. You:",
    answers: [
      { text: "fetched and carried for the sick", tokens: ["foraging", "persuasion", "heat"], gives: { fact: "sign.frost", stage: 2 } },
      { text: "kept the forge fire in for the smith, who was down with it", tokens: ["smithing", "heat", "smithing"], gives: { rel: "dorn", text: "Dorn the smith was a journeyman in your hamlet that winter; he remembers who kept his fire" } },
      { text: "were sick yourself, and lived", tokens: ["persuasion", "foraging", "heat"], gives: { fact: "sign.snow", stage: 2 } },
      { text: "ran messages up the river road", tokens: ["evasion", "blades", "persuasion"], gives: { fact: "place.stone", stage: 2 } },
    ],
  },
  {
    title: "At twelve you were put to work. You went:",
    answers: [
      { text: "to the smith, as a striker", tokens: ["smithing", "smithing", "blades"], gives: { fact: "mat.iron", stage: 3 } },
      { text: "to the reed-beds with the cutters", tokens: ["foraging", "foraging", "blades"], gives: { fact: "mat.reed", stage: 3 } },
      { text: "to the ferry, taking fares", tokens: ["persuasion", "persuasion", "foraging"], gives: { fact: "law.exchange.price", stage: 1 } },
      { text: "to a drover, on the roads", tokens: ["evasion", "blades", "foraging"], gives: { fact: "mat.leather", stage: 3 } },
    ],
  },
  {
    title: "At fourteen, someone taught you something nobody had to. It was:",
    answers: [
      { text: "how to hold a blade and not cut yourself", tokens: ["blades", "blades", "evasion"], gives: { item: "knife", q: 3 } },
      { text: "how to gather warmth into the hands, properly", tokens: ["heat", "heat", "foraging"], gives: { fact: "law.tendency.wet", stage: 2 } },
      { text: "how to bargain without lying", tokens: ["persuasion", "persuasion", "smithing"], gives: { fact: "law.exchange.bargain", stage: 1 } },
      { text: "how to read the sky", tokens: ["foraging", "evasion", "foraging"], gives: { fact: "sign.storm", stage: 3 } },
    ],
  },
  {
    title: "At sixteen there was trouble. You:",
    answers: [
      { text: "stood your ground in a fight you did not start", tokens: ["blades", "blades", "evasion"], gives: { fact: "sp.fen-boar", stage: 1 } },
      { text: "talked your way out of it", tokens: ["persuasion", "evasion", "persuasion"], gives: { item: "cloak", q: 3 } },
      { text: "worked until it was forgotten", tokens: ["smithing", "foraging", "smithing"], gives: { fact: "mat.ash", stage: 3 } },
      { text: "went off alone into the fen for a week", tokens: ["foraging", "evasion", "heat"], gives: { fact: "place.wallow", stage: 2 } },
    ],
  },
  {
    title: "At eighteen you left for Hollin, because:",
    answers: [
      { text: "there is a forge there, and work at it", tokens: ["smithing", "smithing", "persuasion"], gives: { rel: "dorn", text: "you wrote ahead to Dorn the smith, and he answered" } },
      { text: "the fen there is wide and full", tokens: ["foraging", "foraging", "heat"], gives: { rel: "mira", text: "your mother's people are Mira's people; she knows your name" } },
      { text: "they say the Leaning Stone keeps its word", tokens: ["heat", "persuasion", "heat"], gives: { fact: "law.exchange.trial", stage: 1 } },
      { text: "there was nothing left for you at home", tokens: ["evasion", "blades", "evasion"], gives: { item: "hedge-knife", q: 3 } },
    ],
  },
];

/**
 * An Oshen childhood (DEC-0067; races.md §4.2): the first years are spent gilled, in the nursery pool,
 * and end at the Landing, when the gills close. The first two chapters differ; the rest of a life
 * down the river is the same river. Each Oshen answer spends exactly what the human one beside it does.
 */
export const OSHEN_CHAPTERS: Chapter[] = [
  {
    title: "The year you were four, still gilled, the river came into the nursery pool. You:",
    answers: [
      { text: "rode it out under the bank, where the elders had shown you", tokens: ["foraging", "evasion", "foraging"], gives: { fact: "sign.storm", stage: 2 } },
      { text: "kept the little ones together till the water went down", tokens: ["heat", "persuasion", "foraging"], gives: { rel: "mira", text: "Mira of Withy End was a pool-keeper then; she remembers the child who kept the little ones together" } },
      { text: "followed the flood out into the drowned fields, and came back", tokens: ["smithing", "smithing", "evasion"], gives: { fact: "mat.steel", stage: 2 } },
      { text: "were swept down to the reeds and found at dawn", tokens: ["evasion", "foraging", "evasion"], gives: { fact: "place.wallow", stage: 1 } },
    ],
  },
  {
    title: "The summer of your Landing, when the gills closed and you came up out of the water for good, your mornings went to:",
    answers: [
      { text: "the eel traps with your mother", tokens: ["foraging", "foraging", "blades"], gives: { fact: "sp.fen-boar", stage: 2 } },
      { text: "the dry-land smith, who paid in crusts", tokens: ["smithing", "smithing", "heat"], gives: { fact: "method.forging", stage: 2 } },
      { text: "the warm stones by the hearth, learning what dry heat is", tokens: ["heat", "heat", "foraging"], gives: { item: "phial", q: 2 } },
      { text: "the dry-land children, mostly fighting them", tokens: ["blades", "evasion", "persuasion"], gives: { item: "hedge-knife", q: 3 } },
    ],
  },
  ...CHAPTERS.slice(2),
];

export type People = "human" | "oshen";
export const chaptersFor = (people: People): Chapter[] => (people === "oshen" ? OSHEN_CHAPTERS : CHAPTERS);
/** An Oshen's body on land: quicker and sharper-eyed, lighter and less enduring (races.md §4.2). */
export const PEOPLE_ATTRS: Record<People, Record<string, number>> = { human: {}, oshen: { agi: 5, per: 5, str: -5, end: -5 } };

/** What a set of answers makes: skills, attributes and the eight results. */
export function originOf(answers: number[], people: People = "human"): { skills: Record<string, number>; attrs: Record<string, number>; results: Result[] } {
  const skills: Record<string, number> = Object.fromEntries(ORIGIN_SKILLS.map((k) => [k, 0]));
  const attrs: Record<string, number> = {};
  const results: Result[] = [];
  chaptersFor(people).forEach((ch, i) => {
    const a = ch.answers[answers[i] ?? 0];
    for (const k of a.tokens) {
      skills[k] += i < 4 ? 2 : 3;
      const at = SKILL_ATTRS[k][0];
      attrs[at] = (attrs[at] ?? 0) + 1;
    }
    results.push(a.gives);
  });
  for (const [k, v] of Object.entries(PEOPLE_ATTRS[people])) attrs[k] = (attrs[k] ?? 0) + v;
  return { skills, attrs, results };
}

/** "Decide for me": answers drawn from the world's seed. */
export function seededAnswers(w: World): number[] {
  return CHAPTERS.map((_, i) => worldDraw(w, 4, "origin", i));
}
