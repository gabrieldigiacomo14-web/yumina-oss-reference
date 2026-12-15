// Usage: ../tools/node_modules/.bin/tsx stability.mts [seeds=20] [years=200]
// The first two-hundred-year headless stability run (world-simulation.md §6).
import { runStability } from "./src/stability.ts";
const seeds = Number(process.argv[2] ?? 20), years = Number(process.argv[3] ?? 200);
const out: any[] = [];
for (let s = 1; s <= seeds; s++) {
  const r = runStability(s, years, s === 1);
  const pop = r.years.map((y) => y.people);
  const ratio = (n: number) => Math.round((n * 100) / r.start.people);
  let noReeve = 0, worstGap = 0;
  for (const y of r.years) { noReeve = y.reeve ? 0 : noReeve + 1; worstGap = Math.max(worstGap, noReeve); }
  const decades: number[] = [];
  for (let d = 0; d < r.years.length; d += 10) decades.push(r.years.slice(d, d + 10).reduce((a, y) => a + y.chronicle, 0));
  const last = r.years[r.years.length - 1];
  const peoples = Object.keys(r.start.byPeople);
  const extinct = peoples.filter((k) => !last.byPeople[k]);
  const routeFail = Object.keys(last.routes).filter((k) => r.years.some((y) => y.routes[k] === 0));
  const row = { seed: s, min: Math.min(...pop.map(ratio)), max: Math.max(...pop.map(ratio)), end: ratio(last.people), byPeople: last.byPeople, start: r.start.byPeople, worstGap, top10: last.top10, top1: last.top1, fewestPerDecade: Math.min(...decades), extinct, routeFail, fenEnd: last.fen, kb: Math.round(r.bytes / 1024), s: Math.round(r.ms / 1000) };
  out.push(row);
  console.log(JSON.stringify(row));
  if (s === 1) {
    const fs = await import("node:fs");
    fs.writeFileSync(process.env.STAB_OUT ?? "/tmp/stab-seed1.txt", r.texts.join("\n") + "\n\n" + r.years.map((y) => JSON.stringify(y)).join("\n"));
  }
}
