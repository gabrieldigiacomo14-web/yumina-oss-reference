// Offices and succession (04-systems/world-simulation.md §4; DEC-0019 rule 2): the story is
// attached to the office, not to one person's survival. When a holder dies the office passes
// by will, by the custom of the trade, or lapses; what only the holder knew may die with them.
import { worldDraw } from "../../uwe/src/resolve.ts";
import { logEvent } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import { bandOf } from "./region.ts";
import type { Community } from "./region.ts";
import type { Person } from "./people.ts";

export interface Office {
  id: string;
  title: string;
  /** an entity id, "player", or null when vacant */
  holder: string | null;
  since: number;
  /** what holding it carries */
  perks: { heals?: boolean; teaches?: string; teaching?: number; lends?: boolean; keeps?: boolean };
  /** where the holder works by day */
  at: [number, number];
  /** trades from which a successor is found when no will names one */
  from: string[];
  /** set once an office that starts open has been filled for the first time */
  opened?: boolean;
  /** the holder keeps their own day's work: the office is held beside a trade (the reeve) */
  keepsDay?: boolean;
}

export function newOffices(): Record<string, Office> {
  return {
    smith: { id: "smith", title: "the smith of the east end", holder: "dorn", since: 0, perks: { lends: true }, at: [13, 3], from: ["wheelwright", "cooper", "carter", "labourer", "farmer"] },
    stall: { id: "stall", title: "the keeper of the crossroads stall", holder: null, since: 0, perks: { keeps: true }, at: [17, 9], from: ["carter", "baker", "alewife", "weaver", "cooper", "tanner"] },
    reeve: { id: "reeve", title: "the reeve of Hollin", holder: null, since: 0, perks: {}, at: [9, 13], from: ["weaver", "carter", "miller", "cooper", "baker", "mason"], keepsDay: true },
    healer: { id: "healer", title: "the wise-woman of Withy End", holder: "mira", since: 0, perks: { heals: true, teaches: "foraging", teaching: 40 }, at: [26, 31], from: ["eel-fisher", "reed-cutter", "basket-maker", "fowler", "ferryman", "peat-cutter"] },
  };
}

export function officeOf(w: World, id: string): Office | undefined {
  const com = (w.regions["sallow-mid"] as any)?.com as (Community & { offices?: Record<string, Office> }) | undefined;
  return com?.offices?.[id];
}

/** The person who holds an office, if it is held by someone other than the player. */
export function holderOf(w: World, id: string): Person | null {
  const o = officeOf(w, id);
  if (!o || !o.holder || o.holder === "player") return null;
  const n = w.ents[o.holder] as unknown as Person | undefined;
  return n && !n.dead ? n : null;
}

/**
 * Dorn's will: he leaves the forge to a hand he trusts and respects, who can do the work.
 * Read at his death, from the state of the world at that moment.
 */
export function willNamesPlayer(n: Person, playerSkill: number): boolean {
  return playerSkill >= 25 && n.rel.trust >= 15 && n.rel.resp >= 20 && n.rel.fam >= 30;
}

/** Fill every office whose holder has died. Called by the daily event after deaths. */
export function succession(w: World, day: number, playerSkill: (skill: string) => number): void {
  const com = (w.regions["sallow-mid"] as any).com as Community & { offices?: Record<string, Office> };
  const say = (t: string) => logEvent(w, "say", t);
  for (const o of Object.values(com.offices ?? {})) {
    if (!o.holder && o.id === "reeve" && o.opened) {
      // The moot chooses a new reeve at the next sitting: by custom, the steadiest householder of the trades that serve.
      const heir = customHeir(w, com, o, day);
      if (heir) {
        o.holder = heir;
        o.since = day;
        install(w.ents[heir] as any, o);
        com.chron.push({ day, text: `${(w.ents[heir] as any).name} has been chosen reeve of Hollin.` });
      }
      continue;
    }
    if (!o.holder || o.holder === "player") continue;
    const old = w.ents[o.holder] as unknown as Person | undefined;
    if (old && !old.dead) continue;
    // What the holder alone could show dies with them (DEC-0019 rule 3); the world keeps other routes to it.
    if (old?.shows) {
      com.chron.push({ day, text: `What ${old.name} knew of the ${old.shows === "quench" ? "Quenching Palm" : old.shows} went into the ground with her, untaught.` });
      old.shows = undefined;
    }
    for (const k of Object.keys(o.perks) as (keyof Office["perks"])[]) if (old) (old as any)[k] = undefined;
    const heir = o.id === "smith" && old && willNamesPlayer(old, playerSkill("smithing")) ? "player" : customHeir(w, com, o, day);
    o.holder = heir;
    o.since = day;
    if (heir === "player") {
      com.chron.push({ day, text: `${old?.name ?? "The old holder"} left the forge to you, before witnesses. You are ${o.title} now.` });
      say(`${old?.name ?? "The old holder"} named you in the will. The forge is yours: no fee to pay at your own fire.`);
    } else if (heir) {
      const n = w.ents[heir] as any;
      install(n, o);
      n.line = o.id === "smith" ? `"I've the forge now. Dorn's prices, near enough, and I'll learn the rest." ${n.name} wipes their hands.` : o.id === "reeve" ? `"They have made me reeve. I did not ask for it."` : o.id === "stall" ? `"I keep the stall now. Same prices as the dealers set, and I count the stock every morning."` : `"Someone has to know the herbs, now. It may as well be me." ${n.name} looks tired.`;
      com.chron.push({ day, text: `${n.name} has taken up the place of ${o.title}.` });
    } else {
      com.chron.push({ day, text: `No one has taken up the place of ${o.title}. It stands empty.` });
    }
  }
}

/** The trade's custom: the steadiest grown hand from the households that could take the office up. */
export function customHeir(w: World, com: Community & { offices?: Record<string, Office> }, o: Office, day: number): string | null {
  const heir = pickHeir(w, com, o, day, o.from);
  // The vale will not go without a reeve for want of a weaver: the moot takes any steady householder (DEC-0056).
  return heir ?? (o.id === "reeve" ? pickHeir(w, com, o, day, null) : null);
}

function pickHeir(w: World, com: Community & { offices?: Record<string, Office> }, o: Office, day: number, from: string[] | null): string | null {
  let heir: string | null = null;
  let best = -1;
  for (const id in w.ents) {
    const f = w.ents[id] as any;
    if (f.kind !== "npc" || f.dead || f.sick || f.hh === undefined || (from && !from.includes(f.trade))) continue;
    const h = com.hh.find((x) => x.id === f.hh);
    const i = h ? h.k.indexOf(f.serial) : -1;
    if (!h || i < 0 || bandOf(h.pe, day - h.m[i]) !== 1) continue;
    if (Object.values(com.offices ?? {}).some((x) => x.holder === id)) continue;
    const score = worldDraw(w, 1000, "office", o.id, id, day);
    if (score > best) {
      best = score;
      heir = id;
    }
  }
  return heir;
}

function install(n: any, o: Office): void {
  Object.assign(n, o.perks);
  n.office = o.id;
  if (o.keepsDay) return;
  const home = n.sched?.night ?? [n.x, n.y];
  n.sched = { dawn: o.at, morning: o.at, midday: o.at, afternoon: o.at, evening: home, night: home };
  n.office = o.id;
}

/** Offices held by townsfolk from the start (the stall): filled by the trade's custom once the folk are on the map. */
export function fillOpenOffices(w: World, day: number): void {
  const com = (w.regions["sallow-mid"] as any).com as Community & { offices?: Record<string, Office> };
  for (const o of Object.values(com.offices ?? {})) {
    if (o.holder !== null || o.opened || (o.id !== "stall" && o.id !== "reeve")) continue;
    o.opened = true;
    const heir = customHeir(w, com, o, day);
    o.holder = heir;
    o.since = day;
    if (heir) {
      const n = w.ents[heir] as any;
      install(n, o);
      if (o.id === "stall") n.line = `"Eggs, bread, salt, eel when there's eel. Prices are the dealers', not mine; don't argue them with me."`;
      else n.line = `"I'm reeve this year, for my sins. The moot sits on the green at midday on market days. Anyone may come; householders may speak."`;
    }
  }
}
