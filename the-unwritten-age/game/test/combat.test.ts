import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld } from "../../uwe/src/world.ts";
import { oddsPercent } from "../../uwe/src/resolve.ts";
import { duel, fenBoarSow, fighter, PADDED_JACK, severityOf, SHORT_SWORD, SPEAR, strike, strikeBase, strikeOdds } from "../src/combat.ts";

const novice = (weapon = SHORT_SWORD, over: object = {}) =>
  fighter({ id: "you", name: "You", attack: 23, defence: 18, str: 52, agi: 55, weapon, cover: PADDED_JACK, resolve: 55, ...over });

test("the worked example's numbers: bases, odds and severities", () => {
  const you = novice();
  const sow = fenBoarSow();
  you.guarding = true;
  // Her charge against a guarded novice, both in mud: (30 − 10) − (18 + 15 − 10) = −3.
  assert.equal(strikeBase(sow, you, { poorFooting: true, charging: true }), -3);
  assert.deepEqual(strikeOdds(sow, you, { poorFooting: true }), oddsPercent(-3));
  assert.equal(strikeOdds(sow, you, { poorFooting: true }).reduce((a, b) => a + b, 0) >= 99, true);
  // The novice's answer: (23 − 10) − (20 − 10) = +3.
  you.guarding = false;
  assert.equal(strikeBase(you, sow, { poorFooting: true }), 3);
  // Severity bands for a human-sized body: 1–3 graze, 4–8 light, 9–15 serious, 16–24 grave, 25+ mortal.
  assert.deepEqual([3, 4, 8, 9, 15, 16, 24, 25].map((f) => severityOf(f, you)), [1, 2, 2, 3, 3, 4, 4, 5]);
  // The same force into the sow (half again a human's mass, hardy) is lighter.
  assert.equal(severityOf(6, sow), 1);
  assert.equal(severityOf(12, sow), 2);
});

test("a strike is reproducible and wounds are records", () => {
  const run = () => {
    const w = createWorld(42);
    const you = novice();
    const sow = fenBoarSow();
    const out = [];
    for (let i = 0; i < 6; i++) out.push(strike(w, i % 2 ? you : sow, i % 2 ? sow : you).text);
    return JSON.stringify([out, you.wounds, sow.wounds, you.blood]);
  };
  assert.equal(run(), run());
});

function distribution(make: () => ReturnType<typeof novice>, n: number, opts: object) {
  const tally: Record<string, number> = {};
  let ticks = 0;
  for (let seed = 1; seed <= n; seed++) {
    const w = createWorld(seed);
    const you = make();
    const sow = fenBoarSow();
    const r = duel(w, you, sow, { charge: true, poorFooting: true, fleeAt: 3, noPursuit: true, ...opts });
    const worst = you.wounds.reduce((m, x) => Math.max(m, x.severity), 0);
    const key = r.outcome === "a-fled" ? (worst >= 4 ? "escaped-grave" : worst >= 3 ? "escaped-serious" : worst >= 1 ? "escaped-light" : "escaped-unhurt") : r.outcome;
    tally[key] = (tally[key] ?? 0) + 1;
    ticks += r.ticks;
  }
  const pct: Record<string, number> = {};
  for (const k of Object.keys(tally).sort()) pct[k] = Math.round((tally[k] * 1000) / n) / 10;
  return { pct, meanSeconds: Math.round(ticks / n) / 10 };
}

test("calibration: a second-month novice surprised by a fen boar sow in reed mud (1,000 keyed fights)", () => {
  const d = distribution(() => novice(), 1000, {});
  console.log("sword:", JSON.stringify(d));
  const p = d.pct;
  const dead = p["a-dead"] ?? 0;
  const down = p["a-down"] ?? 0;
  const escaped = (p["escaped-grave"] ?? 0) + (p["escaped-serious"] ?? 0) + (p["escaped-light"] ?? 0) + (p["escaped-unhurt"] ?? 0);
  const won = (p["b-dead"] ?? 0) + (p["b-down"] ?? 0) + (p["b-fled"] ?? 0);
  // Measured on 2026-12-15: about 27% gravely wounded (6% of them down), 68% away with a serious
  // wound, 4% with a light one, under 1% drive her off, no deaths inside the fight (a grave wound
  // left untreated bleeds out afterwards). Bounds, so that small rule changes do not break the build
  // but a change of character does.
  assert.ok(dead <= 3, "death in the fight " + dead);
  const grave = down + (p["escaped-grave"] ?? 0);
  assert.ok(grave >= 15 && grave <= 40, "gravely wounded " + grave);
  assert.ok(escaped >= 55, "gets away " + escaped);
  assert.ok(won <= 10, "wins " + won);
  assert.ok(d.meanSeconds < 30, "fights are short: " + d.meanSeconds);
});

test("preparation and skill change the odds", () => {
  const base = distribution(() => novice(), 600, {});
  const mail = distribution(() => novice(SHORT_SWORD, { cover: { cut: 16, pierce: 11, crush: 8 } }), 600, {});
  const practised = distribution(() => novice(SPEAR, { attack: 50, defence: 45 }), 600, { fleeAt: 4 });
  console.log("mail:", JSON.stringify(mail.pct), "practitioner with spear:", JSON.stringify(practised.pct));
  const grave = (d: any) => (d.pct["a-dead"] ?? 0) + (d.pct["a-down"] ?? 0) + (d.pct["escaped-grave"] ?? 0);
  const won = (d: any) => (d.pct["b-dead"] ?? 0) + (d.pct["b-down"] ?? 0) + (d.pct["b-fled"] ?? 0);
  assert.ok(grave(mail) < grave(base) - 15, "mail over padding turns grave wounds into lighter ones");
  assert.ok(won(practised) > 30, "a Practitioner with a spear often drives her off: " + won(practised));
  assert.ok(grave(practised) < 10);
});
