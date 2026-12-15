import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly } from "../../uwe/src/engine.ts";
import { HOUR, MINUTE, DAY } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import { fighter, strike } from "../src/combat.ts";
import { capacityOf, coverOf, describe, loadOf, makeItem, metalFor, qualityCap, valueOf, warmthOf, weaponOf, weightOf, zoneCover } from "../src/items.ts";
import { playerBody, wornItems } from "../src/encounter.ts";
import { createGame, makePlan, newWorld, player, sellPrice } from "../src/rules.ts";

const run = (g: ReturnType<typeof createGame>, w: World, t: number) => advanceExactly(g.engine, w, t);
function walk(g: ReturnType<typeof createGame>, w: World, x: number, y: number) {
  assert.equal(g.engine.exec(w, { type: "go", actor: "player", x, y }).ok, true);
  run(g, w, w.core.now + 5 * MINUTE);
}

test("items: force, protection, weight, warmth and value follow from form, material, quality and condition", () => {
  // The calibrated combat numbers come out of the rules (combat-and-interaction.md §10).
  assert.equal(weaponOf(makeItem("a", "short-sword"))!.force, 13);
  assert.equal(weaponOf(makeItem("a", "short-sword", 2, ["steel", "ash"]))!.force, 16);
  assert.equal(weaponOf(makeItem("a", "short-sword", 5))!.force, 17);
  assert.equal(weaponOf(makeItem("a", "short-sword", 2, undefined, 30))!.force, 11);
  assert.equal(weaponOf(makeItem("a", "short-sword", 2, undefined, 0)), null);
  assert.equal(weaponOf(makeItem("a", "hedge-knife"))!.force, 8);
  assert.equal(weaponOf(makeItem("a", "staff"))!.force, 8);
  assert.deepEqual(coverOf(makeItem("a", "padded-jack")), { cut: 5, pierce: 3, crush: 5 });
  assert.deepEqual(coverOf(makeItem("a", "mail-shirt")), { cut: 16, pierce: 11, crush: 8 });
  assert.equal(weightOf(makeItem("a", "mail-shirt")), 8970);
  assert.equal(weightOf(makeItem("a", "knife")), 145);
  // Bronze mail is heavier and a little weaker than iron.
  assert.ok(weightOf(makeItem("a", "mail-shirt", 2, ["bronze"])) > 8970);
  assert.ok(coverOf(makeItem("a", "mail-shirt", 2, ["bronze"])).cut! < 16);
  const clothes = [makeItem("a", "shirt"), makeItem("b", "hose"), makeItem("c", "shoes")];
  assert.equal(warmthOf(clothes), 16);
  assert.equal(warmthOf([...clothes, makeItem("d", "cloak")]), 31);
  // Soaked: wool keeps half its warmth, linen none, leather most.
  assert.equal(warmthOf(clothes, 100), 0 + 5 + 1);
  assert.ok(valueOf(makeItem("a", "knife", 4)) > valueOf(makeItem("a", "knife", 2)));
  assert.ok(valueOf(makeItem("a", "knife", 2, undefined, 20)) < valueOf(makeItem("a", "knife", 2)));
  assert.equal(describe(makeItem("a", "knife", 3)), "good knife of bog iron, sound");
  assert.equal(describe(makeItem("a", "knife", 3), false), "good knife of a grey metal, sound");
  assert.equal(metalFor("knife"), 128);
  // Values agree with the valley's price list (economy-and-professions.md §1): knife 10c, cloak 2s, spear 2s, sword 12s.
  const near = (form: string, farthings: number) => assert.ok(Math.abs(valueOf(makeItem("v", form)) - farthings) <= farthings * 0.2, `${form}: ${valueOf(makeItem("v", form))} against ${farthings}`);
  near("knife", 40);
  near("cloak", 96);
  near("spear", 96);
  near("short-sword", 576);
  assert.deepEqual([qualityCap(12, "careful"), qualityCap(30, "careful"), qualityCap(45, "masterwork"), qualityCap(12, "quick")], [2, 3, 5, 1]);
});

test("gear: what is worn protects only where it lies, and the hand's weapon is the one used", () => {
  const g = createGame();
  const w = newWorld(3);
  const p = player(w);
  let b = playerBody(p as any);
  assert.equal(b.weapon.name, "hedge-knife");
  assert.equal(b.weapon.force, 8);
  assert.deepEqual(Object.keys(b.zones!).sort(), ["abdomen", "chest", "left arm", "left leg", "right arm", "right leg"]);
  assert.equal(g.engine.exec(w, { type: "wield" }).ok, true);
  b = playerBody(p as any);
  assert.equal(b.weapon.name, "fists");
  assert.equal(g.engine.exec(w, { type: "wield", item: "i2" }).error, "not-for-the-hand");
  // A jack over the shirt: layers add on the chest; the head stays bare.
  p.items.push(makeItem("j", "padded-jack"));
  assert.equal(g.engine.exec(w, { type: "wear", item: "j" }).ok, true);
  run(g, w, w.core.now + 2 * MINUTE);
  b = playerBody(p as any);
  assert.deepEqual(b.zones!.chest, { cut: 6, pierce: 3, crush: 6 });
  assert.equal(b.zones!.head, undefined);
  // A blow lands on the zone's own cover, not on an average.
  const a = fighter({ id: "a", name: "A", attack: 200, defence: 0, weapon: { name: "blade", force: 6, type: "cut", ticks: 10 } });
  const d = fighter({ id: "d", name: "D", attack: 0, defence: 0, weapon: a.weapon, zones: zoneCover([makeItem("m", "mail-shirt")]) });
  let stopped = 0;
  let through = 0;
  for (let i = 0; i < 40; i++) {
    const r = strike(w, a, d);
    if (["chest", "abdomen", "right arm", "left arm"].includes(r.zone!)) {
      assert.equal(r.severity, 0);
      stopped++;
    } else {
      assert.ok(r.severity > 0);
      through++;
    }
    d.dead = d.down = false;
  }
  assert.ok(stopped > 0 && through > 0);
  // Carrying: a bushel of grain is most of an easy load.
  assert.equal(capacityOf(p), 25000);
  const before = loadOf(p);
  p.inv.grain = 1;
  assert.equal(loadOf(p) - before, 22000);
});

test("cold: thin clothes make for a cold night, a cloak keeps it out, and no clothes at all kill by morning in Icebreak", () => {
  const night = (prep: (g: ReturnType<typeof createGame>, w: World) => void) => {
    const g = createGame();
    const w = newWorld(5);
    // Out in the open, on the green: the cot's roof would keep the worst off.
    player(w).x = 12;
    player(w).y = 11;
    prep(g, w);
    run(g, w, DAY + 5 * HOUR);
    return { w, p: player(w) };
  };
  const plain = night(() => {});
  assert.ok(plain.p.cold! >= 40, "cold by the small hours: " + plain.p.cold);
  assert.notEqual(plain.p.pending, "dead");
  assert.ok(plain.w.log.some((e) => e.d === "You are cold."));
  const cloaked = night((g, w) => {
    player(w).items.push(makeItem("c", "cloak"));
    assert.equal(g.engine.exec(w, { type: "wear", item: "c" }).ok, true);
  });
  assert.ok(cloaked.p.cold! < 40, "a cloak keeps the night out: " + cloaked.p.cold);
  const bare = night((_g, w) => {
    player(w).worn = [];
  });
  assert.equal(bare.p.pending, "dead");
  assert.ok(bare.w.log.some((e) => String(e.d).startsWith("You can no longer feel your hands")), "the warning comes before the end");
});

test("making: a knife at Dorn's second anvil takes money, metal, an hour and two uncertain operations", () => {
  const made: number[] = [];
  let ruined = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const g = createGame();
    const w = newWorld(seed);
    const p = player(w);
    walk(g, w, 14, 4);
    if (seed === 1) assert.equal(g.engine.exec(w, { type: "make", form: "knife", intent: "careful" }).error, "the-smith-does-not-know-you");
    (w.ents.dorn as any).rel.fam = 10;
    p.coins = 40;
    const plan = makePlan(w, "knife", "careful");
    assert.deepEqual([plan.parts, plan.fee, plan.cap], [36, 12, 2]);
    assert.ok(plan.metalCost >= 3 && plan.metalCost <= 6, "iron by weight: " + plan.metalCost);
    assert.equal(plan.odds.reduce((a, b) => a + b, 0), 100);
    assert.equal(g.engine.exec(w, { type: "make", form: "knife", intent: "careful" }).ok, true);
    assert.equal(p.coins, 40 - plan.fee - plan.metalCost);
    run(g, w, w.core.now + 6 * HOUR + MINUTE);
    assert.equal(p.activity, null);
    const it = p.items.find((i) => i.form === "knife");
    if (it) {
      assert.equal(it.maker, "you");
      made.push(it.q);
    } else {
      ruined++;
      assert.ok(p.metal! > 0, "half the metal comes back");
    }
  }
  // A Novice turns out poor and plain knives and spoils some; never better than plain.
  assert.ok(made.every((q) => q <= 2));
  assert.ok(made.includes(1) && made.includes(2), "both poor and plain appear: " + made.join(""));
  assert.ok(ruined >= 1 && ruined <= 20, "ruined " + ruined);
});

test("making: skill and intent set the ceiling; a piece can be set aside, taken up or scrapped; a bar in the pack is used first", () => {
  const g = createGame();
  const w = newWorld(8);
  const p = player(w);
  walk(g, w, 14, 4);
  (w.ents.dorn as any).rel.fam = 10;
  p.coins = 400;
  p.skills.smithing = 95;
  p.inv.iron = 1;
  // A sword is nine days' work; a hatchet is one.
  assert.deepEqual([makePlan(w, "short-sword", "careful").parts, makePlan(w, "hatchet", "masterwork").parts, makePlan(w, "hatchet", "quick").cap], [540, 96, 4]);
  const plan = makePlan(w, "hatchet", "careful");
  assert.deepEqual([plan.parts, plan.fee, plan.cap, plan.usesBar, plan.metalCost], [48, 16, 5, true, 0]);
  assert.equal(g.engine.exec(w, { type: "make", form: "hatchet", intent: "careful" }).ok, true);
  assert.equal(p.inv.iron, 0);
  assert.equal(p.metal, 2000 - metalFor("hatchet"));
  run(g, w, w.core.now + 2 * HOUR);
  assert.equal(g.engine.exec(w, { type: "halt-activity" }).ok, true);
  assert.equal(p.unfinished!.done, 12);
  assert.equal(g.engine.exec(w, { type: "make", form: "knife", intent: "quick" }).error, "a-half-made-piece-is-on-the-anvil");
  assert.equal(g.engine.exec(w, { type: "resume-make" }).ok, true);
  p.fatigue = 0;
  run(g, w, w.core.now + 7 * HOUR);
  const axe = p.items.find((i) => i.form === "hatchet");
  assert.ok(axe && axe.q >= 3, "a master's careful hatchet is good or better: " + axe?.q);
  // A long piece stops when the arms give out and waits; scrapping it gives back half the metal.
  p.fatigue = 80;
  assert.equal(g.engine.exec(w, { type: "make", form: "spear", intent: "careful" }).ok, true);
  run(g, w, w.core.now + 3 * HOUR);
  assert.equal(p.activity, null);
  assert.ok(p.unfinished && p.unfinished.done >= 5 && p.unfinished.done < 84, "set aside part-way: " + p.unfinished?.done);
  const metal = p.metal!;
  assert.equal(g.engine.exec(w, { type: "scrap" }).ok, true);
  assert.equal(p.metal, metal + Math.floor(metalFor("spear") / 2));
  assert.equal(p.unfinished, null);
});

test("items at the stall and the forge: a bought cloak is a thing to wear, a spare knife sells by its state, a worn blade can be mended", () => {
  const g = createGame();
  const w = newWorld(2);
  const p = player(w);
  p.coins = 600;
  walk(g, w, 16, 10);
  run(g, w, 9 * HOUR);
  assert.equal(g.engine.exec(w, { type: "buy", good: "cloak" }).ok, true);
  const cloak = p.items.find((i) => i.form === "cloak")!;
  assert.ok(cloak && p.inv.cloak === undefined);
  assert.equal(g.engine.exec(w, { type: "wear", item: cloak.id }).ok, true);
  run(g, w, w.core.now + 2 * MINUTE);
  assert.equal(warmthOf(wornItems(p)), 31);
  assert.equal(g.engine.exec(w, { type: "sell", good: "cloak" }).error, "nothing-to-sell", "not the one on your back");
  assert.equal(g.engine.exec(w, { type: "buy", good: "knife" }).ok, true);
  const knife = p.items.find((i) => i.form === "knife")!;
  const sound = sellPrice(w, "knife");
  knife.cond = 30;
  assert.ok(sellPrice(w, "knife") < sound);
  knife.q = 4;
  knife.cond = 100;
  assert.ok(sellPrice(w, "knife") > sound);
  const coins = p.coins;
  const fine = sellPrice(w, "knife");
  assert.equal(g.engine.exec(w, { type: "sell", good: "knife" }).ok, true);
  assert.equal(p.coins, coins + fine);
  assert.equal(p.items.some((i) => i.form === "knife"), false);
  // Too much to carry is refused.
  p.inv.grain = 2;
  assert.equal(g.engine.exec(w, { type: "buy", good: "charcoal" }).error, "too-heavy-to-carry");
  p.inv.grain = 0;
  // Mending the hedge-knife at the forge.
  walk(g, w, 14, 4);
  run(g, w, w.core.now + 10 * MINUTE);
  (w.ents.dorn as any).rel.fam = 10;
  p.skills.smithing = 60;
  const hk = p.items.find((i) => i.form === "hedge-knife")!;
  assert.equal(hk.cond, 80);
  assert.equal(g.engine.exec(w, { type: "mend", item: hk.id }).error, undefined);
  run(g, w, w.core.now + 90 * MINUTE);
  assert.ok(hk.cond > 80 && hk.max < 100, `mended to ${hk.cond} of ${hk.max}`);
  assert.equal(g.engine.exec(w, { type: "mend", item: "i2" }).error, "not-forge-work");
});
