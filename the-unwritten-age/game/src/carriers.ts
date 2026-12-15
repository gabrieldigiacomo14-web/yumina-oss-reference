// Carriers of knowledge and the three-routes rule (04-systems/knowledge-and-discovery.md; DEC-0030, DEC-0051).
// Laws can be unknown but never lost: every principle keeps a route by experiment, which nobody can
// take away. Everything else that teaches lives in carriers that the world can lose: a teacher dies,
// a book rots. Teachers in the neighbouring towns may leave an apprentice behind (a copy) or not.
// The routes table says, for each major capability, every way it can be come by and whether that
// way exists in this world now; a build test holds the rule of three kinds.
import { worldDraw } from "../../uwe/src/resolve.ts";
import type { World } from "../../uwe/src/world.ts";
import { LESSONS } from "./people.ts";
import { songKept } from "./sunkhall.ts";

/** What a book teaches, to what stage, and the hours it takes to read it through once. */
export const BOOKS: Record<string, { topics: Record<string, number>; hours: number; title: string }> = {
  primer: { title: "the Lector's primer", topics: { "principle.flow": 2, "principle.light": 2, "principle.motion": 2 }, hours: 6 },
};

export interface PortTeacher {
  name: string;
  /** what they can teach and how far */
  fact: string;
  to: number;
  fee: number;
  dead?: boolean;
}

/** Teachers in the neighbouring towns at the start of the game. */
export const PORT_TEACHERS: Record<string, PortTeacher[]> = {
  "ansels-weir": [{ name: "Oda Tamsett, millwright of the Weir", fact: "principle.motion", to: 2, fee: 120 }],
  sallowmouth: [
    { name: "Brother Callan, a League store-sealer", fact: "principle.light", to: 2, fee: 150 },
    { name: "Brother Callan, a League store-sealer", fact: "principle.flow", to: 2, fee: 150 },
  ],
};

/** Once a year a teacher may die; about one time in two an apprentice takes up what they taught. */
export function teachersYear(w: World, town: string, teachers: PortTeacher[], day: number, chron: { day: number; text: string }[]): void {
  for (const t of teachers) {
    if (t.dead) continue;
    if (worldDraw(w, 40, "teacher-dies", town, t.name, t.fact, day) !== 0) continue;
    const heir = worldDraw(w, 2, "apprentice", town, t.name, t.fact, day) === 0;
    if (heir) {
      t.name = `${t.name.split(",")[0]}'s apprentice`;
      chron.push({ day, text: `${t.name.replace("'s apprentice", "")} has died; an apprentice carries on the teaching.` });
    } else {
      t.dead = true;
      chron.push({ day, text: `${t.name.split(",")[0]} has died, and no one was taught all they knew.` });
    }
  }
}

export type RouteKind = "experiment" | "teacher" | "text" | "threshold" | "told";
export interface Route {
  kind: RouteKind;
  how: string;
  /** whether this route exists in this world as it now is */
  open: (w: World) => boolean;
}

const alive = (w: World, id: string) => !!w.ents[id] && !(w.ents[id] as any).dead;
const portTeacher = (fact: string) => (w: World) =>
  Object.values(w.regions).some((r: any) => (r?.teachers ?? []).some((t: PortTeacher) => t.fact === fact && !t.dead));
const books = (w: World) => (((w.regions.sallowmouth as any)?.books ?? 0) > 0) || ((w.ents.player as any)?.items ?? []).some((i: any) => i.form === "primer" && i.cond > 0);
const lesson = (who: string, fact: string) => (w: World) => alive(w, who) && (LESSONS[who] ?? []).some((l) => l.fact === fact);

/** Every way each major capability can be had. An experiment route is never closed: laws are never lost. */
export const ROUTES: Record<string, Route[]> = {
  // A mystery's carriers (history.md §6.2): these can all be lost but the site and its Trace.
  "hist.hall": [
    { kind: "text", how: "the Hollin Charter Roll in the reeve's chest", open: (w) => !!(w.regions["sallow-mid"] as any)?.com?.hall?.roll },
    { kind: "told", how: "Thessane's Shutting, the pool-keepers' song", open: (w) => songKept(w) },
    { kind: "experiment", how: "Thessane's Trace at the Pool, and the hall itself", open: () => true },
  ],
  "principle.flow": [
    { kind: "experiment", how: "rain turned aside over open water at the fen's edge, seen twice", open: () => true },
    { kind: "teacher", how: "Mira shows the Quenching Palm; Brother Callan in Sallowmouth", open: (w) => alive(w, "mira") || portTeacher("principle.flow")(w) },
    { kind: "text", how: "the Lector's primer, sold in Sallowmouth", open: books },
  ],
  "principle.light": [
    { kind: "experiment", how: "the fen lights, watched on two still nights", open: () => true },
    { kind: "teacher", how: "Mira of Withy End; Brother Callan in Sallowmouth", open: (w) => lesson("mira", "principle.light")(w) || portTeacher("principle.light")(w) },
    { kind: "text", how: "the Lector's primer", open: books },
  ],
  "principle.motion": [
    { kind: "experiment", how: "straining on three days against a weight too great to move", open: () => true },
    { kind: "teacher", how: "Oda Tamsett, millwright at Ansel's Weir", open: portTeacher("principle.motion") },
    { kind: "text", how: "the Lector's primer", open: books },
  ],
  "method.forging": [
    { kind: "experiment", how: "making pieces at the forge", open: () => true },
    { kind: "teacher", how: "Dorn's lessons", open: lesson("dorn", "method.forging") },
    { kind: "told", how: "Dorn's talk of the work, once he knows you", open: (w) => alive(w, "dorn") },
  ],
  "sp.fen-boar": [
    { kind: "experiment", how: "meeting a sow of the fen (there are always more in the reeds)", open: () => true },
    { kind: "teacher", how: "Mira's lessons", open: lesson("mira", "sp.fen-boar") },
    { kind: "told", how: "asking about the fen", open: (w) => alive(w, "mira") },
  ],
  "sp.grey-wolf": [
    { kind: "experiment", how: "reading wolf-sign and meeting wolves (the hills always have more)", open: () => true },
    { kind: "teacher", how: "Mira's lessons", open: lesson("mira", "sp.grey-wolf") },
    { kind: "told", how: "asking about the Holt", open: (w) => alive(w, "mira") },
  ],
  "law.exchange.price": [
    { kind: "threshold", how: "asking at the Leaning Stone", open: () => true },
    { kind: "teacher", how: "Mira's lessons", open: lesson("mira", "law.exchange.price") },
    { kind: "told", how: "asking Mira or Wynn about the Stone", open: (w) => alive(w, "mira") || alive(w, "wynn") },
  ],
};

/** The distinct kinds of route open for a capability in this world now. */
export function openKinds(w: World, id: string): RouteKind[] {
  return [...new Set(ROUTES[id].filter((r) => r.open(w)).map((r) => r.kind))];
}
