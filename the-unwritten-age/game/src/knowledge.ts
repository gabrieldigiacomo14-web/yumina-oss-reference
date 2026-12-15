// What the character knows (04-systems/knowledge-and-discovery.md): facts held in stages,
// each marked by how it was come by. The interface shows the character's knowledge, not the
// world's: names, numbers and odds sharpen as the stage rises.
import { logEvent } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import { MATERIALS } from "./items.ts";

export type How = "told" | "read" | "seen" | "tested" | "taught";
export const STAGES = ["unknown", "noticed", "familiar", "understood", "mastered"];

export interface Fact {
  /** stage 1–4 */
  s: number;
  how: How;
  from?: string;
  t: number;
  /** distinct observations or trials made so far, for facts learned by evidence */
  seen?: string[];
  /** held wrongly: the character believes the topic's wrong text (DEC-0045) */
  x?: 1;
  /** distinct pieces of experience against a wrong belief so far */
  no?: string[];
}

export interface Knower {
  facts?: Record<string, Fact>;
}

export interface Topic {
  kind: "material" | "creature" | "law" | "sign" | "place" | "person" | "method" | "custom" | "history";
  title: string;
  /** what the character can say of it at stages 1, 2 and 3 (4 repeats 3 unless given) */
  text: string[];
  /** a common wrong belief about it: what is said, and how many contrary sightings undo it */
  wrong?: { text: string; undo: number };
}

const material = (id: string, familiar: string, exact: string): [string, Topic] => {
  const m = MATERIALS[id];
  return ["mat." + id, { kind: "material", title: m.name, text: [`You have heard the name: ${m.name}. You could not pick it out.`, familiar, exact + ` Hardness ${m.hard}, toughness ${m.tough}, edge ${m.edge}.`] }];
};

export const TOPICS: Record<string, Topic> = Object.fromEntries([
  material("iron", "Bog iron: tough, takes a fair edge, rusts.", "Bog iron, smelted from fen ore: the valley's working metal."),
  material("steel", "Bloomery steel: harder than iron and holds a far better edge; only a skilled smith makes it.", "Bloomery steel: iron worked with charcoal until it hardens."),
  material("bronze", "Bronze: a yellow trade metal, heavy, does not rust.", "Bronze: copper and tin, cast not forged."),
  material("ash", "Ash: springy and light. The wood for hafts.", "Ash wood: the best haft and shaft wood in the valley."),
  material("oak", "Blackmast oak: heavy, hard, slow to rot.", "Blackmast oak from the Hangerwood."),
  material("withy", "Sallow withy: bends without breaking. Baskets, hurdles.", "Sallow withy from the fen edge."),
  material("reed", "Reed: thatch and tinder. Burns fast when dry.", "Greyfen reed."),
  material("linen", "Linen: cool and light. No warmth in it once wet.", "Linen: loses all its warmth soaked."),
  material("wool", "Wool: warm, and still some use wet.", "Wool: keeps half its warmth soaked through."),
  material("leather", "Leather: tough, turns a little rain.", "Leather: keeps most of its warmth wet; rots if left so."),
  material("bone", "Bone: hard but brittle.", "Bone, antler and tusk."),
  material("flint", "Flint: takes a wicked edge and shatters at a knock.", "Flint from the chalk downs."),
  ["sp.fen-boar", { kind: "creature", title: "The fen boar", text: ["Something big roots in the south reeds. You have seen what it does to the mud.", "A fen boar sow: she charges whoever comes within a few strides of her young, and she is much stronger than a man. Her hide turns a light blade. She does not follow far.", "The fen boar sow: her charge is her worst blow, half as hard again as any after it; in the mud neither of you fights well; she breaks off when badly hurt, and lets go of anyone who gives ground steadily."], wrong: { text: "The fen boar sow will not touch you if you stand stock still and look her in the eye.", undo: 1 } }],
  ["law.tendency.wet", { kind: "law", title: "Heat on wet ground", text: ["The Ember Hand took more out of you on wet ground than on dry.", "Heat is dearer the wetter the ground: clearly more on damp earth, far more where it is soaked.", "The Ember Hand costs twice the mana on damp ground, four times on soaked ground and six times on ice. The world gives up what is likely cheaply and what is unlikely dearly."] }],
  ["principle.light", { kind: "law", title: "The fen lights", text: ["On still nights there are lights over the Greyfen that are not fires.", "The fen lights are held light: not burning, not reflected. Something there is steering light itself.", "Light can be steered as heat can: gathered and held in a place, or thinned away. It is a principle, and it can be learned."] }],
  // The Sunk Hall (history.md §6.2; DEC-0054). History lives only in carriers, and can be lost with them.
  ["hist.hall", { kind: "history", title: "The drowned hall of the ledger-men", text: ["There is supposed to be something old under the Greyfen.", "Hollin's Charter forbids anyone to dig at \"the drowned hall of the ledger-men\" in the fen. It is real enough to have been written into law."] }],
  ["hist.keeper", { kind: "history", title: "Thessane's Shutting", text: ["The fen families have a song about a woman who shut something.", "The pool-keepers' song: Thessane, the last Keeper, shut the hall and stopped the pumps, and the fen came back over it. She did it so that what was in it would not be sent east."] }],
  ["hist.way", { kind: "history", title: "The way to the door", text: ["The song gives landmarks: from the Standing Pool, south, to where the reed grows thin and nothing sings.", "Where the reed grows thin south of the Pool and the midges will not gather, the hall lies under the peat; its door faces the Pool."] }],
  ["hist.terms", { kind: "history", title: "The terms of the door", text: ["The woman at the Pool said something about the door, and about what was owed.", "Thessane's terms: the door opens to one who gives back what was levied. Pour a full store into the threshold and it will open; it asks nothing else."] }],
  ["hist.closing", { kind: "history", title: "On the Spent Field", text: ["The hall kept a book on why the old world ended.", "On the Spent Field: the Inscriptions of the Ivathi did not only use mana. They used up what was possible in the ground they bound, and the Closing came when the last Fixing found nothing left to spend."] }],
  ["principle.flow", { kind: "law", title: "Rain that does not land", text: ["In the rain at the fen's edge there was a patch of water the drops did not dimple.", "Twice now you have seen rain turned aside over open water, as if the water were being told where to go.", "Water can be steered: drawn out of the air, or driven off. Flow is a principle, and it can be learned."] }],
  ["principle.motion", { kind: "law", title: "A weight that will not shift", text: ["You put your whole weight to something and it would not move.", "Twice now a weight has refused you, and it felt less like the wood's heaviness than its stubbornness.", "A thing's staying where it is can be leaned on as warmth can be gathered: Motion is a principle, and it can be learned."] }],
  ["law.exchange.price", { kind: "law", title: "The Stone names its price", text: ["They say the Leaning Stone tells you the whole price before you agree.", "The Leaning Stone sets out everything given and everything owed before you say yes, and holds you to nothing if you take your hand away.", "A Threshold's terms are whole and exact before acceptance, and are kept to the letter by both sides. What is not in the terms is not owed."] }],
  ["law.exchange.bargain", { kind: "law", title: "A bargain", text: ["A bargain: something given now for something paid now.", "A bargain is paid for at once, and what it gives is used up in the using.", "A bargain's price is taken on acceptance; nothing remains owing afterwards."] }],
  ["law.exchange.trial", { kind: "law", title: "A trial", text: ["A trial: a hardship taken on for a lasting gain.", "A trial costs you while it lasts and pays only if you finish what it asks.", "A trial's reward is permanent and is given only on completion; the hardship ends with it."] }],
  ["law.exchange.borrowing", { kind: "law", title: "A borrowing", text: ["A borrowing: a skill lent from what you may become.", "What is borrowed teaches you nothing while you hold it, and the price falls due when the term ends.", "A borrowing is paid at its end, in the same coin it lent, and dearer each time it is asked."] }],
  ["sign.gnats", { kind: "sign", title: "Gnats at dusk", text: ["Gnats danced at dusk, and the next day was no different for it.", "Gnats dance on any warm still evening. They tell you nothing about tomorrow."], wrong: { text: "Gnats dancing thick at dusk mean rain the next day.", undo: 3 } }],
  ["sign.storm", { kind: "sign", title: "Low swifts and a west wind", text: ["Swifts flew low under a backing wind, and the next day broke in storm.", "Low swifts and a wind backing west mean foul weather tomorrow."] }],
  ["sign.snow", { kind: "sign", title: "A ring round the moon", text: ["There was a ring round the moon, and snow the day after.", "A ring round the moon and iron in the air mean snow tomorrow."] }],
  ["sign.frost", { kind: "sign", title: "Sharp stars", text: ["The sky cleared hard at evening, and it froze in the night.", "A sky that clears hard at evening with sharp stars means frost by morning."] }],
  ["place.stone", { kind: "place", title: "The Leaning Stone", text: ["There is a standing stone east of the crossroads that people ask things of.", "The Leaning Stone, by the fen path east of the crossroads: a Threshold. It will make a bargain, set a trial, or lend."] }],
  ["sp.grey-wolf", { kind: "creature", title: "The grey wolf", text: ["A wolf hunts the Holt. Its prints are as wide as your palm.", "A grey wolf: it keeps clear of people by day and in the full months, and comes at dusk and in the lean months from the Long Vigil to the thaw. Lighter than a man and much quicker. Someone who goes quietly can get past it.", "The grey wolf: its rush is its worst bite; it goes for the legs; it breaks off sooner than a boar when hurt, and lets go of anyone who faces it and gives ground. Fire turns it."], wrong: { text: "A wolf will not come near anyone carrying iron.", undo: 1 } }],
  ["place.holt-den", { kind: "place", title: "The Holt den", text: ["Something dens in the rocks at the north-east of the Holt.", "The wolf's den is under the rocks in the north-east corner of the Holt. The spring in the middle is where it drinks."] }],
  ["place.wallow", { kind: "place", title: "The old wallow", text: ["There is a wallow in the south reeds.", "The old wallow in the south-east reeds, where a sow has farrowed. Best left alone until Seedfall is out."] }],
  ["custom.market-day", { kind: "custom", title: "Market day", text: ["Every sixth day is market day in Hollin.", "On market day the dealers take a smaller cut: buy and sell then."] }],
  ["method.forging", { kind: "method", title: "Forging a piece", text: ["A piece is made at the anvil and finished in the quench.", "Two moments decide a forged piece, the forging and the quench, and the worse of the two sets its quality. Hurried work can never be better than poor or plain.", "Quality follows the worse of the forging and the quench, capped by the smith's rank: plain for a novice, good for an apprentice, fine for a practised hand, superb only for an expert taking pains."] }],
  ["method.wet-wool", { kind: "method", title: "Wet clothes", text: ["Wet clothes are cold clothes.", "Soaked linen is worse than nothing; soaked wool is still worth wearing."] }],
]);

/** How well the character knows a thing. A wrong belief is no use in judging: it counts as nothing. */
export function stageOf(p: Knower, id: string): number {
  const f = p.facts?.[id];
  return f && !f.x ? f.s : 0;
}

export function heldWrong(p: Knower, id: string): boolean {
  return !!p.facts?.[id]?.x;
}

/** Raise a fact to at least this stage. Returns true if the character now knows more. */
export function learnFact(w: World, p: Knower, id: string, stage: number, how: How, from?: string, sure = false): boolean {
  const facts = (p.facts ??= {});
  const old = facts[id];
  if (old?.x) {
    // A wrong belief gives way to what is tested or properly taught, or to the word of someone
    // who knows the matter by their craft (`sure`), whatever its stage. Mere sightings undo it
    // only through contradict(), one by one; gossip does not undo it at all.
    if (how !== "tested" && how !== "taught" && !sure) return false;
    return correct(w, p, id, stage, how, from);
  }
  if (old && old.s >= stage) return false;
  const f: Fact = { s: stage, how, t: w.core.now };
  if (from) f.from = from;
  if (old?.seen) f.seen = old.seen;
  facts[id] = f;
  const topic = TOPICS[id];
  if (topic) logEvent(w, "say", `You note (${how}): ${topic.text[Math.min(stage, topic.text.length) - 1]}`);
  return true;
}

/**
 * Be told the common wrong belief about a topic (DEC-0045). It is held as firmly as a true
 * thing told, and shows like one in the journal. Someone who already knows better is not moved.
 */
export function mislearn(w: World, p: Knower, id: string, from: string): boolean {
  const t = TOPICS[id];
  const facts = (p.facts ??= {});
  if (!t?.wrong || facts[id]) return false;
  facts[id] = { s: 2, how: "told", from, t: w.core.now, x: 1 };
  logEvent(w, "say", `You note (told): ${t.wrong.text}`);
  return true;
}

/**
 * One piece of experience against a wrong belief. Distinct ones add up; enough of them and the
 * belief goes, replaced by what experience shows (stage 1 of the true text).
 */
export function contradict(w: World, p: Knower, id: string, key: string): boolean {
  const f = p.facts?.[id];
  const t = TOPICS[id];
  if (!f?.x || !t?.wrong) return false;
  const no = f.no ?? [];
  if (no.includes(key)) return false;
  f.no = [...no, key];
  if (f.no.length < t.wrong.undo) return false;
  return correct(w, p, id, 1, "seen");
}

function correct(w: World, p: Knower, id: string, stage: number, how: How, from?: string): boolean {
  const facts = p.facts!;
  const old = facts[id];
  const t = TOPICS[id];
  const f: Fact = { s: Math.max(1, stage), how, t: w.core.now };
  if (from) f.from = from;
  facts[id] = f;
  logEvent(w, "say", `You were ${old.from ? "told by " + old.from : "told"} that ${lower(t.wrong!.text)} It is not so. ${t.text[Math.min(f.s, t.text.length) - 1]}`);
  return true;
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * Evidence: record one distinct observation; the stage is the number of distinct ones, up to
 * `cap`. The same observation twice proves nothing new.
 */
export function observe(w: World, p: Knower, id: string, key: string, cap: number, how: How = "seen"): boolean {
  const facts = (p.facts ??= {});
  const seen = facts[id]?.seen ?? [];
  if (seen.includes(key)) return false;
  const next = [...seen, key];
  const stage = Math.min(cap, next.length);
  const rose = learnFact(w, p, id, stage, how);
  facts[id] = { ...(facts[id] ?? { s: stage, how, t: w.core.now }), seen: next };
  return rose;
}

export function factText(id: string, stage: number, wrong = false): string {
  const t = TOPICS[id];
  if (wrong && t?.wrong) return t.wrong.text;
  return t && stage > 0 ? t.text[Math.min(stage, t.text.length) - 1] : "";
}

export interface JournalLine {
  id: string;
  kind: string;
  title: string;
  stage: string;
  how: How;
  from?: string;
  text: string;
}

/** Everything known, most lately learned first. */
export function journalOf(p: Knower): JournalLine[] {
  const facts = p.facts ?? {};
  return Object.keys(facts)
    .filter((id) => TOPICS[id])
    .sort((a, b) => facts[b].t - facts[a].t || (a < b ? -1 : 1))
    .map((id) => {
      const line: JournalLine = { id, kind: TOPICS[id].kind, title: TOPICS[id].title, stage: STAGES[facts[id].s], how: facts[id].how, text: factText(id, facts[id].s, !!facts[id].x) };
      if (facts[id].from) line.from = facts[id].from;
      return line;
    });
}

/**
 * Odds as the character can judge them (SYS-KNOW §3): exact when the matter is understood,
 * to the nearest ten when familiar, and in words when it is not known.
 */
export function showOdds(o: number[], stage: number): string {
  if (stage >= 3) return `great ${o[4]}% · success ${o[3]}% · partial ${o[2]}% · failure ${o[1]}% · disaster ${o[0]}%`;
  const good = o[3] + o[4];
  const bad = o[0] + o[1];
  if (stage >= 2) {
    const r = (n: number) => Math.round(n / 10) * 10;
    return `roughly: goes well ${r(good)}% · half-way ${r(o[2])}% · goes badly ${r(bad)}%`;
  }
  return good >= 60 ? "You think it should go well." : bad >= 60 ? "You think it will go badly." : good > bad + 15 ? "You think the chances are a little in your favour." : bad > good + 15 ? "You think the chances are against you." : "You cannot tell how it will go.";
}

/** What a newly made character already knows: a smith's boy from the edge of the fen. */
export function startingFacts(now: number): Record<string, Fact> {
  const f = (s: number): Fact => ({ s, how: "seen", t: now });
  return {
    "mat.iron": f(2), "mat.ash": f(2), "mat.oak": f(2), "mat.withy": f(2), "mat.reed": f(2), "mat.linen": f(2), "mat.wool": f(2), "mat.leather": f(2), "mat.bone": f(2),
    "mat.flint": f(1), "mat.steel": f(1),
    "custom.market-day": f(1), "method.forging": f(1), "method.wet-wool": f(1), "place.stone": f(1),
  };
}
