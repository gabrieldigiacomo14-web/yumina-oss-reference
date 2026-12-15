// Sandbox check of the player's own workshop (DEC-0059): in the tollhouse back room with the lease
// and an anvil, the player builds the hearth through the interface, is offered their own anvil, and
// delivers a household's order. Run from game/: ../tools/node_modules/.bin/tsx run-workshop.mts
// (local sandbox; not hosted Yumina)
import { advanceExactly } from "../uwe/src/engine.ts";
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { cardFiles } from "./build.mts";
import { createGame, newWorld, player } from "./src/rules.ts";
import { changedVars } from "./src/store.ts";
import { makeItem } from "./src/items.ts";
import { newShop, SHOP_ANVIL } from "./src/shop.ts";

const g = createGame();
const w = newWorld(5);
advanceExactly(g.engine, w, 2 * 864000 + 9 * 36000);
const p = player(w) as any;
Object.assign(p, { pending: null, act: null, activity: null, path: [], coins: 1000, nourish: 80, x: SHOP_ANVIL[0], y: SHOP_ANVIL[1] + 1 });
p.shop = { ...newShop(2), anvil: true, orders: [{ id: 1, hh: "h3", who: "One of the Fielders", form: "sickle", price: 55, due: 14 }] };
w.ents["shop-anvil"] = { id: "shop-anvil", kind: "thing", map: "hollin-east", x: SHOP_ANVIL[0], y: SHOP_ANVIL[1], name: "your anvil", type: "shop-anvil", glyph: "a", solid: false } as any;
p.items.push(makeItem("i90", "sickle", 2));
p.items.push(makeItem("i91", "knife", 2, undefined, 100, "you"));
const vars = changedVars(w, {});
const drive = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const has = (label: string) => Array.from(document.querySelectorAll("button")).some((x) => (x.textContent || "").includes(label));
  const click = (label: string) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").includes(label));
    if (b) (b as HTMLButtonElement).click();
    return !!b;
  };
  await wait(400);
  const out: any = {};
  out.build = click("Build a forge hearth");
  for (let i = 0; i < 120 && !host.variables.uw_ents.player.shop?.hearth; i++) await wait(250);
  out.built = !!host.variables.uw_ents.player.shop?.hearth;
  // The build ends with a halt; play on.
  click("Play") || click("Resume") || click("▶");
  await wait(500);
  out.ownAnvil = has("Make at your own anvil");
  const before = host.variables.uw_ents.player.coins;
  out.deliver = click("Deliver the sickle");
  await wait(500);
  out.paid = host.variables.uw_ents.player.coins - before;
  // A made piece hung on the nail by the door for market day (DEC-0066).
  out.hang = click("Hang on the nail for sale: plain knife");
  await wait(400);
  out.onNail = (host.variables.uw_ents.player.shop?.forSale ?? []).includes("i91");
  return out;
};
const r = await runInSandbox(bundle("index.tsx", cardFiles()), { call: drive.toString(), mount: true, variables: vars, screenshot: "dist/p2-workshop.png", viewport: { width: 390, height: 844 }, timeout: 60000 } as any);
console.log(JSON.stringify(r));
process.exit(r.error || !r.build || !r.built || !r.ownAnvil || !r.deliver || r.paid !== 55 || !r.hang || !r.onNail ? 1 : 0);
