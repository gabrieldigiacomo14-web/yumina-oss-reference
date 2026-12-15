// Items (04-systems/items-materials-crafting.md): an item is a form, the material of each
// part, a quality and a condition. Everything else (weight, force, protection, warmth,
// value) is derived here by rule. Integer arithmetic only.
import type { DamageType, Weapon } from "./combat.ts";

export interface Material {
  id: string;
  name: string;
  /** what someone who does not know the material sees */
  plain: string;
  hard: number;
  tough: number;
  edge: number;
  /** grams per 10 millilitres */
  dens: number;
  /** warmth of one clothing layer, in degrees */
  warm: number;
  /** percent of warmth kept when soaked */
  wetKeep: number;
  /** coppers per kilogram */
  cost: number;
  metal?: boolean;
}

const mat = (id: string, name: string, plain: string, hard: number, tough: number, edge: number, dens: number, warm: number, wetKeep: number, cost: number, metal?: boolean): Material => ({ id, name, plain, hard, tough, edge, dens, warm, wetKeep, cost, metal });

export const MATERIALS: Record<string, Material> = Object.fromEntries(
  [
    mat("ash", "ash wood", "pale wood", 20, 45, 5, 7, 0, 0, 2),
    mat("oak", "blackmast oak", "dark wood", 30, 50, 5, 9, 0, 0, 3),
    mat("withy", "sallow withy", "woven wands", 8, 60, 0, 5, 0, 0, 1),
    mat("reed", "reed", "reed", 3, 20, 0, 2, 2, 0, 1),
    mat("linen", "linen", "cloth", 2, 30, 0, 3, 4, 0, 40),
    mat("wool", "wool", "cloth", 2, 30, 0, 3, 10, 50, 30),
    mat("leather", "leather", "hide", 10, 55, 0, 9, 6, 70, 24),
    mat("bone", "bone", "bone", 35, 25, 25, 18, 0, 0, 4),
    mat("flint", "flint", "dark stone", 60, 5, 55, 26, 0, 0, 6),
    mat("bronze", "bronze", "a yellow metal", 45, 55, 40, 88, 0, 0, 120, true),
    mat("iron", "bog iron", "a grey metal", 45, 70, 35, 78, 0, 0, 30, true),
    mat("steel", "bloomery steel", "a grey metal", 65, 55, 65, 78, 0, 0, 90, true),
    mat("glass", "lantern glass", "glass", 50, 5, 0, 25, 0, 0, 40),
  ].map((m) => [m.id, m]),
);

export interface Form {
  id: string;
  name: string;
  group: "tool" | "weapon" | "clothing" | "armour";
  /** role, default material, volume in millilitres. The first part is the working part. */
  parts: [string, string, number][];
  weapon?: { force: number; type: DamageType; ticks: number; charge?: number };
  wear?: { slot: string; zones: string[]; /** percent of the material's resistance against cut, pierce, crush */ k: [number, number, number]; /** percent of the material's warmth */ warm: number };
  /** making it: skill, difficulty, labour in ten-minute parts (a knife is most of a day; a sword, nine days) */
  make?: { skill: string; difficulty: number; parts: number };
}

const TORSO = ["chest", "abdomen"];
const ARMS = ["right arm", "left arm"];
const LEGS = ["right leg", "left leg"];

export const FORMS: Record<string, Form> = Object.fromEntries(
  (
    [
      { id: "hedge-knife", name: "hedge-knife", group: "tool", parts: [["blade", "iron", 25], ["grip", "ash", 60]], weapon: { force: 8, type: "cut", ticks: 12 }, make: { skill: "smithing", difficulty: 22, parts: 36 } },
      { id: "knife", name: "knife", group: "tool", parts: [["blade", "iron", 15], ["grip", "ash", 40]], weapon: { force: 7, type: "cut", ticks: 10 }, make: { skill: "smithing", difficulty: 25, parts: 36 } },
      { id: "sickle", name: "sickle", group: "tool", parts: [["blade", "iron", 20], ["grip", "ash", 50]], weapon: { force: 7, type: "cut", ticks: 13 }, make: { skill: "smithing", difficulty: 28, parts: 42 } },
      { id: "hatchet", name: "hatchet", group: "tool", parts: [["head", "iron", 80], ["haft", "ash", 300]], weapon: { force: 13, type: "cut", ticks: 17 }, make: { skill: "smithing", difficulty: 30, parts: 48 } },
      { id: "hammer", name: "hammer", group: "tool", parts: [["head", "iron", 120], ["haft", "ash", 250]], weapon: { force: 11, type: "crush", ticks: 16 }, make: { skill: "smithing", difficulty: 24, parts: 30 } },
      { id: "staff", name: "staff", group: "weapon", parts: [["shaft", "ash", 1400]], weapon: { force: 12, type: "crush", ticks: 14 } },
      { id: "spear", name: "spear", group: "weapon", parts: [["head", "iron", 35], ["shaft", "ash", 900]], weapon: { force: 14, type: "pierce", ticks: 15, charge: 130 }, make: { skill: "smithing", difficulty: 30, parts: 84 } },
      { id: "short-sword", name: "short sword", group: "weapon", parts: [["blade", "iron", 110], ["grip", "ash", 60]], weapon: { force: 13, type: "cut", ticks: 15 }, make: { skill: "smithing", difficulty: 45, parts: 540 } },
      { id: "phial", name: "sealed glass phial", group: "tool", parts: [["vessel", "glass", 60]] },
      { id: "primer", name: "Lector's primer of the four laws", group: "tool", parts: [["cover", "leather", 150], ["leaves", "linen", 250]] },
      { id: "shirt", name: "shirt", group: "clothing", parts: [["cloth", "linen", 900]], wear: { slot: "body", zones: [...TORSO, ...ARMS], k: [6, 0, 6], warm: 100 } },
      { id: "tunic", name: "tunic", group: "clothing", parts: [["cloth", "wool", 1800]], wear: { slot: "over", zones: [...TORSO, ...ARMS], k: [8, 3, 8], warm: 100 } },
      { id: "hose", name: "hose", group: "clothing", parts: [["cloth", "wool", 1200]], wear: { slot: "legs", zones: LEGS, k: [6, 0, 6], warm: 100 } },
      { id: "cloak", name: "cloak", group: "clothing", parts: [["cloth", "wool", 5000]], wear: { slot: "cloak", zones: [...TORSO, ...ARMS], k: [8, 3, 8], warm: 150 } },
      { id: "hood", name: "hood", group: "clothing", parts: [["cloth", "wool", 800]], wear: { slot: "head", zones: ["head"], k: [6, 0, 6], warm: 50 } },
      { id: "shoes", name: "shoes", group: "clothing", parts: [["upper", "leather", 500]], wear: { slot: "feet", zones: [], k: [0, 0, 0], warm: 40 } },
      { id: "padded-jack", name: "padded jack", group: "armour", parts: [["quilting", "linen", 7000]], wear: { slot: "armour", zones: [...TORSO, ...ARMS], k: [31, 19, 31], warm: 300 } },
      { id: "jerkin", name: "leather jerkin", group: "armour", parts: [["hide", "leather", 1800]], wear: { slot: "armour", zones: TORSO, k: [20, 15, 20], warm: 100 } },
      { id: "cap", name: "leather cap", group: "armour", parts: [["hide", "leather", 350]], wear: { slot: "helm", zones: ["head"], k: [20, 15, 20], warm: 50 } },
      { id: "mail-shirt", name: "mail shirt", group: "armour", parts: [["rings", "iron", 1150]], wear: { slot: "armour", zones: [...TORSO, ...ARMS], k: [28, 19, 14], warm: 0 }, make: { skill: "smithing", difficulty: 55, parts: 4000 } },
    ] as Form[]
  ).map((f) => [f.id, f]),
);

export interface Item {
  id: string;
  form: string;
  /** material of each part, in the form's order */
  mats: string[];
  /** quality 1–5: poor, plain, good, fine, superb */
  q: number;
  /** condition 0–100 */
  cond: number;
  /** the most that mending can restore; falls with each mending */
  max: number;
  maker?: string;
  /** a store's mana, and its leakage toward the next point lost (light.ts) */
  mana?: number;
  lk?: number;
}

export const QUALITY = ["", "poor", "plain", "good", "fine", "superb"];
const QF = [0, 80, 100, 110, 120, 135];

export function makeItem(id: string, form: string, q: number = 2, mats?: string[], cond: number = 100, maker?: string): Item {
  const f = FORMS[form];
  const it: Item = { id, form, mats: mats ?? f.parts.map((p) => p[1]), q, cond, max: 100 };
  if (maker) it.maker = maker;
  return it;
}

/** Worn things work less well: at half condition a tenth less, at a quarter a quarter less; broken at nothing. */
function condPct(it: Item): number {
  return it.cond <= 0 ? 0 : it.cond < 25 ? 75 : it.cond < 50 ? 90 : 100;
}

export function weightOf(it: Item): number {
  const f = FORMS[it.form];
  let g = 0;
  f.parts.forEach((p, i) => (g += Math.floor((p[2] * MATERIALS[it.mats[i]].dens) / 10)));
  return g;
}

/** The weapon an item makes in the hand, or null if it is no weapon or is broken. */
export function weaponOf(it: Item): Weapon | null {
  const f = FORMS[it.form];
  if (!f.weapon || it.cond <= 0) return null;
  const m = MATERIALS[it.mats[0]];
  // An edge is as good as its material; a blunt blow is as good as its mass.
  const matPct = f.weapon.type === "crush" ? 70 + Math.floor((m.dens * 4) / 10) : 65 + m.edge;
  const force = Math.floor((f.weapon.force * matPct * QF[it.q] * condPct(it)) / 1000000);
  const wpn: Weapon = { name: f.name, force: Math.max(1, force), type: f.weapon.type, ticks: f.weapon.ticks };
  if (f.weapon.charge) wpn.charge = f.weapon.charge;
  return wpn;
}

export const FISTS: Weapon = { name: "fists", force: 3, type: "crush", ticks: 10 };

export type Cover = Partial<Record<DamageType, number>>;

/** Protection a worn item gives the zones it covers. */
export function coverOf(it: Item): Cover {
  const f = FORMS[it.form];
  if (!f.wear) return {};
  const m = MATERIALS[it.mats[0]];
  const resist = Math.floor((m.hard + m.tough) / 2);
  const v = (k: number) => Math.floor((resist * k * QF[it.q] * condPct(it) + 500000) / 1000000);
  return { cut: v(f.wear.k[0]), pierce: v(f.wear.k[1]), crush: v(f.wear.k[2]) };
}

/** Layers add up, zone by zone (clothing under armour). */
export function zoneCover(worn: Item[]): Record<string, Cover> {
  const out: Record<string, Cover> = {};
  for (const it of worn) {
    const c = coverOf(it);
    for (const z of FORMS[it.form].wear?.zones ?? []) {
      const o = (out[z] ??= {});
      for (const t of ["cut", "pierce", "crush"] as DamageType[]) o[t] = (o[t] ?? 0) + (c[t] ?? 0);
    }
  }
  return out;
}

/** Degrees of warmth from what is worn; `wet` 0–100 takes away what each material loses soaked. */
export function warmthOf(worn: Item[], wet: number = 0): number {
  let t = 0;
  for (const it of worn) {
    const f = FORMS[it.form];
    if (!f.wear) continue;
    const m = MATERIALS[it.mats[0]];
    const dry = Math.floor((m.warm * f.wear.warm * (it.cond < 25 ? 75 : 100)) / 100);
    t += Math.floor((dry * (10000 - wet * (100 - m.wetKeep))) / 10000);
  }
  return Math.floor(t / 100);
}

/** What a thing is worth new-made at this quality and wear, in coppers, before the market has its say. */
export function valueOf(it: Item): number {
  const f = FORMS[it.form];
  let milli = 0;
  f.parts.forEach((p, i) => (milli += Math.floor((p[2] * MATERIALS[it.mats[i]].dens) / 10) * MATERIALS[it.mats[i]].cost));
  // A master's shop earns about a copper for ten minutes' work, fuel and premises included (SYS-ECON §1).
  const labour = f.make?.parts ?? 40;
  return Math.max(1, Math.floor(((Math.floor(milli / 1000) + labour) * QF[it.q] * (50 + Math.floor(it.cond / 2))) / 10000));
}

export function conditionWord(it: Item): string {
  return it.cond <= 0 ? "broken" : it.cond < 25 ? "failing" : it.cond < 50 ? "worn" : it.cond < 85 ? "used" : "sound";
}

/** How the item reads to its owner. `knows` is whether the material is recognised (SYS-KNOW). */
export function describe(it: Item, knows: boolean = true): string {
  const f = FORMS[it.form];
  const m = MATERIALS[it.mats[0]];
  return `${QUALITY[it.q]} ${f.name} of ${knows ? m.name : m.plain}, ${conditionWord(it)}`;
}

// ----- carrying -----

/** Weight of a unit of each market good, in grams. */
export const GOOD_WEIGHT: Record<string, number> = { bread: 400, grain: 22000, ale: 1100, eel: 300, cheese: 500, tinder: 30, charcoal: 12000, iron: 2000 };

export interface Carrier {
  attrs: Record<string, number>;
  inv: Record<string, number>;
  items?: Item[];
  worn?: string[];
  metal?: number;
}

/** What is carried, in grams. Things worn sit well and count half. */
export function loadOf(p: Carrier): number {
  let g = p.metal ?? 0;
  for (const k in p.inv) g += (GOOD_WEIGHT[k] ?? 0) * p.inv[k];
  for (const it of p.items ?? []) g += p.worn?.includes(it.id) ? Math.floor(weightOf(it) / 2) : weightOf(it);
  return g;
}

/** Easy load in grams: 25 kg at Strength 50. Up to twice that can be carried, badly. */
export function capacityOf(p: Carrier): number {
  return p.attrs.str * 500;
}

export function burdened(p: Carrier): boolean {
  return loadOf(p) > capacityOf(p);
}

// ----- making -----

export type Intent = "quick" | "careful" | "masterwork";
export const INTENTS: Record<Intent, { difficulty: number; cap: number; timePct: number; name: string }> = {
  quick: { difficulty: -10, cap: -1, timePct: 70, name: "quick" },
  careful: { difficulty: 0, cap: 0, timePct: 100, name: "careful" },
  masterwork: { difficulty: 15, cap: 1, timePct: 200, name: "masterwork" },
};

/** The best quality a hand of this skill can reach: Novice plain, Apprentice good, Practitioner fine, Expert superb. */
export function qualityCap(skill: number, intent: Intent): number {
  const base = skill < 25 ? 2 : skill < 40 ? 3 : skill < 55 ? 4 : 5;
  return Math.max(1, Math.min(5, base + INTENTS[intent].cap));
}

/** Quality from the worst critical operation (bands 1–4; a disaster ruins the piece before this is asked). */
export function qualityFrom(worstBand: number, cap: number): number {
  return Math.max(1, Math.min(cap, worstBand));
}

export function makeParts(form: string, intent: Intent): number {
  return Math.max(2, Math.ceil((FORMS[form].make!.parts * INTENTS[intent].timePct) / 100));
}

/** Grams of metal a piece takes: the metal parts plus a tenth lost to scale and filings. */
export function metalFor(form: string): number {
  let g = 0;
  for (const p of FORMS[form].parts) if (MATERIALS[p[1]].metal) g += Math.floor((p[2] * MATERIALS[p[1]].dens) / 10);
  return Math.floor((g * 110) / 100);
}
