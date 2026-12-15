// A whole-year check (DEC-0074): one character lives plainly for a year; prints what they became.
// Usage: ../tools/node_modules/.bin/tsx year.mts [seed=1] [patient|hard]
import { createGame, newWorld, player } from "./src/rules.ts";
const DAY = 864000, HOUR = 36000;
const seed = Number(process.argv[2] ?? 1), style = process.argv[3] ?? "patient";
const g = createGame();
const w = newWorld(seed);
const p = player(w) as any;
g.engine.advanceTo(w, w.core.now + 2 * HOUR);
const stops: Record<string, number> = {};
let guard = 0;
let wasSick = false;
const sickness: string[] = [];
while (w.core.now < 361 * DAY + 7 * HOUR && guard++ < 20000) {
  if (p.pending === "dead") break;
  if (!p.routine && !p.pending && !p.fight) {
    const r = g.engine.exec(w, { type: "leap", to: "season", work: "forge" });
    if (!r.ok) { g.engine.advanceTo(w, w.core.now + HOUR); continue; }
  }
  const r = g.engine.advanceTo(w, w.core.now + 2 * HOUR, 200000);
  if (!!p.sick !== wasSick) { wasSick = !!p.sick; sickness.push((wasSick ? "sick " : "well ") + Math.floor(w.core.now / DAY)); }
  if (!r.halt) continue;
  stops[r.halt.reason] = (stops[r.halt.reason] ?? 0) + 1;
  if (p.routine && r.halt.reason === "activity-ended") continue;
  if (p.routine && r.halt.reason !== "leap-done") g.engine.exec(w, { type: "leap", stop: true });
  if (r.halt.reason === "year-turned") break;
  // A player's answers, by style.
  if (p.pending === "bellows") g.engine.exec(w, { type: style === "patient" ? "patch" : "leave-it" });
  if (p.pending === "intruder") g.engine.exec(w, { type: "intruder", choice: style === "patient" ? "let-go" : "seize" });
  if (p.pending === "moot") g.engine.exec(w, { type: "moot", choice: style === "patient" ? "for" : "silent" });
  if (p.pending === "reckoning") g.engine.exec(w, { type: "reckon", choice: "pay" });
  for (let k = 0; k < 200 && p.pending === "fight"; k++) {
    g.engine.exec(w, { type: "fight", choice: style === "patient" ? "back" : "strike" });
    g.engine.advanceTo(w, w.core.now + 60, 2000);
  }
  if (p.pending && !["dead"].includes(p.pending)) { stops["unanswered:" + p.pending] = 1; p.pending = null; }
}
if (process.argv[4]) console.log(w.log.filter((e: any) => typeof e.d === "string").slice(-Number(process.argv[4])).map((e: any) => Math.floor(e.t / 864000) + " " + e.d).join("\n"));
console.log(JSON.stringify({ sickness, seed, style, day: Math.floor(w.core.now / DAY), dead: p.pending === "dead", stops, coins: p.coins, skills: p.skills, traits: p.traits, named: p.named, years: p.years }, null, 0));
