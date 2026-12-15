// Event rules (world-simulation.md §5; DEC-0052). Each rule has a place, the months it can happen in,
// a chance a day in ten-thousandths, a condition and an effect, and says what happened in the place's
// chronicle. Effects are temporary changes to what a place makes (`fx`, with an end day), changes to
// stock, or delays to the barges. Nothing is scheduled: whether and when is a keyed draw.
import { worldDraw } from "../../uwe/src/resolve.ts";
import type { World } from "../../uwe/src/world.ts";
import { REGION_ID } from "./market.ts";
import type { Region } from "./market.ts";
import type { Fleet } from "./trade.ts";

export interface Effect {
  good: string;
  mk: number;
  until: number;
}

type Place = Region & { fx?: Effect[]; chron?: { day: number; text: string }[]; com?: any };

export interface Rule {
  id: string;
  where: string;
  /** months (0 = Icebreak) it can happen in; all if absent */
  months?: number[];
  chance: number;
  when?: (w: World, r: Place, day: number) => boolean;
  act: (w: World, r: Place, day: number) => string;
}

const fx = (r: Place, good: string, mk: number, until: number) => {
  r.fx = [...(r.fx ?? []).filter((e) => e.good !== good), { good, mk, until }];
};
const has = (r: Place, good: string) => (r.fx ?? []).some((e) => e.good === good);
const fleets = (w: World): Fleet[] => ((w.regions.trade as any)?.fleets ?? []) as Fleet[];

export const RULES: Rule[] = [
  // ----- the middle vale -----
  { id: "spring-flood", where: REGION_ID, months: [0, 1], chance: 60, when: (_w, r) => !has(r, "cheese"),
    act: (_w, r, day) => { r.stock.grain = Math.floor((r.stock.grain * 97) / 100); fx(r, "cheese", 70, day + 20); return "The Sallow is over the meadows below Hollin. Stored barley in the low barns is spoiled and the cows are kept in."; } },
  { id: "murrain", where: REGION_ID, chance: 4, when: (_w, r) => !has(r, "cheese"),
    act: (_w, r, day) => { fx(r, "cheese", 40, day + 90); return "There is murrain among the cattle of the vale. Little cheese will be made this season."; } },
  { id: "eel-run", where: REGION_ID, months: [6, 7], chance: 40, when: (_w, r) => !has(r, "eel"),
    act: (_w, r, day) => { fx(r, "eel", 160, day + 20); return "The eels are running thick on the dark nights. The fen families cannot smoke them fast enough."; } },
  { id: "charcoal-burners-fire", where: REGION_ID, months: [4, 5, 6], chance: 8, when: (_w, r) => !has(r, "charcoal"),
    act: (_w, r, day) => { fx(r, "charcoal", 30, day + 60); return "Fire got into the Hangerwood from a charcoal clamp. The burners have lost a season's wood."; } },
  { id: "house-fire", where: REGION_ID, chance: 5, when: (_w, r) => !!r.com?.hh?.length,
    act: (w, r, day) => {
      const hh = r.com.hh;
      const h = hh[worldDraw(w, hh.length, "fire-house", day)];
      h.$ = Math.floor((h.$ ?? 0) / 4);
      return `A house burned in ${h.pl === "withy" ? "Withy End" : "the east end"}. The family got out, but lost most of what they had.`;
    } },
  { id: "pedlar", where: REGION_ID, chance: 30,
    act: (_w, r) => { r.stock.store += 2; r.stock.knife += 5; return "A pedlar from over the Kelders is selling at the crossroads: knives, needles, and two sealed phials."; } },
  { id: "landing-theft", where: REGION_ID, chance: 6,
    act: (_w, r) => { r.stock.iron = Math.floor((r.stock.iron * 92) / 100); return "Bar iron has gone missing from the landing overnight. The bargemen blame the town and the town blames the bargemen."; } },
  { id: "moot-hall-fire", where: REGION_ID, chance: 2, when: (_w, r) => !!r.com?.hall?.roll,
    act: (_w, r) => { r.com.hall.roll = false; return "The moot-hall burned in the night. The reeve's chest went with it, and the Charter Roll inside."; } },
  // ----- Ansel's Weir -----
  { id: "weir-breach", where: "ansels-weir", months: [0, 1, 10, 11], chance: 15, when: (_w, r) => !has(r, "grain"),
    act: (w, r, day) => { fx(r, "grain", 0, day + 40); for (const f of fleets(w)) if (f.far === "ansels-weir") f.arrive += 6; return "The great weir at Ansel's Weir has breached. The mills stand idle and the barges wait above the break."; } },
  { id: "wool-fair-good", where: "ansels-weir", months: [4], chance: 80, when: (_w, r) => !has(r, "cloak"),
    act: (_w, r, day) => { fx(r, "cloak", 180, day + 30); return "The Weir's wool fair was a good one. The fulling mill is running day and night."; } },
  // ----- Sallowmouth -----
  { id: "salt-fleet", where: "sallowmouth", chance: 20,
    act: (_w, r) => { r.stock.eel += 400; r.stock.iron += 60; return "A big salt fleet is in from the south. There is cheap iron on the quay and fish enough for a month."; } },
  { id: "garrison-levy", where: "sallowmouth", chance: 6,
    act: (_w, r) => { r.purse = Math.floor((r.purse * 70) / 100); return "The Vessarine garrison has taken a forced loan from the Sallowmouth merchants. Coin is short on the quay."; } },
  { id: "fever-ship", where: "sallowmouth", months: [5, 6, 7], chance: 8, when: (_w, r) => !has(r, "bread"),
    act: (_w, r, day) => { fx(r, "bread", 70, day + 30); return "A fever ship came into Sallowmouth. The bakers' quarter is shut and the quay is half empty."; } },
];

/** Apply the day's event rules for one place. */
export function eventsDay(w: World, r: Place, day: number, chronicle: (text: string, rule: string) => void): void {
  r.fx = (r.fx ?? []).filter((e) => e.until > day);
  const month = Math.floor((day % 360) / 30);
  for (const rule of RULES) {
    if (rule.where !== r.id || (rule.months && !rule.months.includes(month))) continue;
    if (rule.when && !rule.when(w, r, day)) continue;
    if (worldDraw(w, 10000, "event", rule.id, day) >= rule.chance) continue;
    chronicle(rule.act(w, r, day), rule.id);
  }
}

/** What a place makes today: its usual percentages with any current effects on top. */
export function makeWith(base: Record<string, number>, r: Place): Record<string, number> {
  const mk = { ...base };
  for (const e of r.fx ?? []) mk[e.good] = Math.floor(((mk[e.good] ?? 100) * e.mk) / 100);
  return mk;
}
