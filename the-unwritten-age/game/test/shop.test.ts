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
