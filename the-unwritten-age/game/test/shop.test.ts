import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly } from "../../uwe/src/engine.ts";
import { DAY, HOUR } from "../../uwe/src/world.ts";
import { atOwnShop, createGame, makePlan, newWorld, player } from "../src/rules.ts";
import { holderOf } from "../src/offices.ts";
import { region } from "../src/market.ts";
import { custom, newShop, SHOP_ANVIL, SHOP_RENT, shopWeek } from "../src/shop.ts";
import { makeItem } from "../src/items.ts";

function setUp() {
  const g = createGame();
  const w = newWorld(5);
  const p = player(w) as any;
  advanceExactly(g.engine, w, 2 * DAY + 10 * HOUR);
  p.pending = null;
  Object.assign(p, { coins: 3000, nourish: 80, act: null, activity: null, path: [] });
  return { g, w, p };
}

test("the reeve gives leave to work a trade only to someone the town has reason to trust", () => {
  const { g, w, p } = setUp();
  const r = holderOf(w, "reeve") as any;
  [p.x, p.y] = [r.x, r.y + 1];
  r.rel.trust = 0;
  assert.equal(g.engine.exec(w, { type: "lease" }).error, "the-reeve-will-not-give-leave-yet");
  r.rel.trust = 10;
  const before = p.coins;
  assert.equal(g.engine.exec(w, { type: "lease" }).ok, true);
  assert.equal(before - p.coins, SHOP_RENT);
  assert.ok(p.shop && !p.shop.hearth && !p.shop.anvil);
});

test("a fitted workshop is worked without the smith's fee, and only at its anvil", () => {
  const { g, w, p } = setUp();
  p.shop = newShop(2);
  [p.x, p.y] = [SHOP_ANVIL[0], SHOP_ANVIL[1] + 1];
  for (const part of ["hearth", "anvil"]) {
    assert.equal(g.engine.exec(w, { type: "fit", part }).ok, true, part);
    advanceExactly(g.engine, w, p.act.t1);
    p.pending = null;
  }
  assert.ok(p.shop.hearth && p.shop.anvil && w.ents["shop-anvil"]);
  assert.ok(atOwnShop(p));
  assert.equal(makePlan(w, "knife", "careful" as any).fee, 0);
  [p.x, p.y] = [13, 4];
  assert.ok(makePlan(w, "knife", "careful" as any).fee > 0, "Dorn's second anvil still costs the fee");
});

test("rent falls due each week; two weeks unpaid and the lease is gone", () => {
  const w = newWorld(2);
  const s = newShop(0);
  const com = region(w).com!;
  const v = () => 40;
  const n = () => "Someone";
  assert.equal(shopWeek(w, s, com, 6, 100, v, n).paid, SHOP_RENT);
  assert.equal(shopWeek(w, s, com, 12, 0, v, n).lapsed, false, "one week behind is borne");
  assert.equal(shopWeek(w, s, com, 18, 0, v, n).lapsed, true, "two weeks behind is not");
});

test("households bring orders to a fitted workshop; kept orders bring more custom, missed ones less", () => {
  const w = newWorld(4);
  const s = { ...newShop(0), hearth: true, anvil: true };
  const com = region(w).com!;
  let came = 0;
  for (let d = 6; d < 6 * 30 && !came; d += 6) {
    shopWeek(w, s, com, d, 1000, () => 40, () => "One of the Fielders");
    came = s.orders.length;
  }
  assert.ok(came > 0, "within half a year someone wants something made");
  const o = s.orders[0];
  assert.ok(o.price >= 44 && o.due > 0);
  const base = custom(s);
  s.kept = 3;
  assert.ok(custom(s) > base);
  s.kept = 0;
  s.missed = 2;
  assert.ok(custom(s) < base);
});

test("an order is paid for when a piece of plain work or better is brought to the workshop", () => {
  const { g, w, p } = setUp();
  p.shop = { ...newShop(2), hearth: true, anvil: true, orders: [{ id: 1, hh: "h1", who: "One of the Fielders", form: "sickle", price: 60, due: 30 }] };
  [p.x, p.y] = [SHOP_ANVIL[0], SHOP_ANVIL[1] + 1];
  assert.equal(g.engine.exec(w, { type: "deliver", order: 1 }).error, "you-have-none-to-give");
  p.items.push(makeItem("s1", "sickle", 1));
  assert.equal(g.engine.exec(w, { type: "deliver", order: 1 }).error, "they-want-plain-work-or-better");
  p.items.push(makeItem("s2", "sickle", 3));
  const before = p.coins;
  assert.equal(g.engine.exec(w, { type: "deliver", order: 1 }).ok, true);
  assert.equal(p.coins - before, 60);
  assert.equal(p.shop.kept, 1);
  assert.ok(!p.items.some((i: any) => i.id === "s2") && p.items.some((i: any) => i.id === "s1"), "the piece good enough went; the poor one stays");
});

// ----- DEC-0066: owning, a hand, pieces for sale -----
import { BUY_AFTER_KEPT, HAND_WAGE, SHOP_PRICE } from "../src/shop.ts";
import { bornOf, householdOf } from "../src/folk.ts";

/** A fitted workshop, the player beside the anvil, on the morning before market day. */
function fitted() {
  const s = setUp();
  s.p.shop = { ...newShop(2), hearth: true, anvil: true };
  [s.p.x, s.p.y] = [SHOP_ANVIL[0], SHOP_ANVIL[1] + 1];
  return s;
}
const marketDayDawn = (g: any, w: any) => {
  const day = Math.floor(w.core.now / DAY);
  const md = day + ((5 - (day % 6) + 6) % 6 || 6);
  advanceExactly(g.engine, w, md * DAY + 7 * HOUR);
};

test("the back room can be bought outright once the moot has seen the player keep their word; then no rent", () => {
  const { g, w, p } = fitted();
  const r = holderOf(w, "reeve") as any;
  [p.x, p.y] = [r.x, r.y + 1];
  assert.equal(g.engine.exec(w, { type: "buy-shop" }).error, "the-moot-wants-to-see-you-keep-your-word-first");
  p.shop.kept = BUY_AFTER_KEPT;
  const before = p.coins;
  assert.equal(g.engine.exec(w, { type: "buy-shop" }).ok, true);
  assert.equal(before - p.coins, SHOP_PRICE);
  assert.ok(p.shop.owned);
  const com = region(w).com!;
  assert.equal(shopWeek(w, p.shop, com, 6, 100, () => 40, () => "x").paid, 0, "no rent on what is yours");
});

test("a hand is taken on, works the player's iron into pieces, is paid on market day, and walks out unpaid", () => {
  const { g, w, p } = fitted();
  const com = region(w).com!;
  const day = Math.floor(w.core.now / DAY);
  const n = Object.values(w.ents).find((e: any) => e.kind === "npc" && e.hh && !e.office && !e.dead && !e.sick && day - (bornOf(com, e) ?? day) >= 16 * 360 && (householdOf(com, e.hh)?.w ?? 0) < 3) as any;
  const kid = Object.values(w.ents).find((e: any) => e.kind === "npc" && e.hh && day - (bornOf(com, e) ?? 0) < 16 * 360) as any;
  if (kid) {
    [p.x, p.y] = [kid.x, kid.y + 1];
    assert.notEqual(g.engine.exec(w, { type: "hire", npc: kid.id }).ok, true, "not a child");
  }
  n.rel.trust = 5;
  [p.x, p.y] = [n.x, n.y + 1];
  if (!g.engine.exec(w, { type: "hire", npc: n.id }).ok) [p.x, p.y] = [n.x + 1, n.y];
  const r = g.engine.exec(w, { type: "hire", npc: n.id });
  assert.ok(r.ok || p.shop.hand, String(r.error));
  assert.equal(p.shop.hand.id, n.id);
  assert.ok(n.hired && n.mem.some((m: any) => m.deed === "hired"));
  p.inv.iron = 3;
  const items = p.items.length, coins = p.coins;
  marketDayDawn(g, w);
  assert.ok(p.items.length > items, "pieces made");
  assert.ok(p.items.some((i: any) => i.maker === "hand"));
  assert.ok(p.inv.iron < 3, "from the player's own bars");
  assert.ok(coins - p.coins >= HAND_WAGE, "the wage was paid");
  // Two weeks with no coin, and the hand goes (the room is owned here, so the rent does not end it first).
  p.shop.owned = true;
  p.coins = 0;
  marketDayDawn(g, w);
  marketDayDawn(g, w);
  assert.equal(p.shop.hand, null);
  assert.equal(n.hired, false);
  assert.ok(n.mem.some((m: any) => m.deed === "unpaid"));
});

test("made pieces hung on the nail sell to households that can afford them, in time", () => {
  const { g, w, p } = fitted();
  for (let k = 0; k < 4; k++) {
    p.itemSeq++;
    p.items.push(makeItem("i" + p.itemSeq, "knife", 2, undefined, 100, "you"));
    assert.equal(g.engine.exec(w, { type: "offer", item: "i" + p.itemSeq }).ok, true);
  }
  assert.equal(g.engine.exec(w, { type: "offer", item: p.items[0].id }).error === undefined, false, "not what is worn or unmade");
  const coins = p.coins;
  for (let wk = 0; wk < 8; wk++) marketDayDawn(g, w);
  assert.ok(p.shop.forSale.length < 4, "some sold");
  assert.ok(p.coins > coins - 8 * 13 - 1, "and were paid for");
});

test("a hand learns the trade from the master, up to the master and never past sixty (DEC-0069)", async () => {
  const { handLearns, handQuality, HAND_SKILL_CAP } = await import("../src/shop.ts");
  let s = 5;
  for (let i = 0; i < 40; i++) s = handLearns(s, 45);
  assert.equal(s, 45);
  assert.equal(handLearns(45, 45), 45, "not past the master");
  assert.equal(handLearns(59, 90), HAND_SKILL_CAP, "never past sixty");
  assert.equal(handLearns(10, 15), 11, "a master barely ahead teaches slowly");
  const share = (skill: number, q: number) => Array.from({ length: 100 }, (_, r) => handQuality(skill, 0, r)).filter((x) => x === q).length;
  assert.equal(share(5, 3), 0, "no good pieces from a beginner");
  assert.ok(share(45, 3) > 0 && share(45, 2) > share(5, 2), "a taught hand makes better work");
});
