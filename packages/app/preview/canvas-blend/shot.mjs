// Screenshots of the canvas preview page, headless. PLAYWRIGHT_PKG=… SHOT_DIR=… node shot.mjs [port] [name prefix]
// Each shot is the real board on a sample card. `pick` clicks one AI's block (its lines stay drawn) and
// moves the pointer off it; `steps` then act on the page and may take further pictures.
// Cards under local/ are real ones kept out of git; a shot whose file is missing is skipped.
import { createRequire } from "module";
import { existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
// PLAYWRIGHT_PKG: the package.json of a playwright-core install. SHOT_DIR: where the pictures go.
if (!process.env.PLAYWRIGHT_PKG || !process.env.SHOT_DIR) { console.error("set PLAYWRIGHT_PKG and SHOT_DIR"); process.exit(1); }
const require = createRequire(process.env.PLAYWRIGHT_PKG);
const { chromium } = require("playwright-core");
const port = process.argv[2] ?? "5249";
const only = process.argv[3];
const out = process.env.SHOT_DIR;
const here = dirname(fileURLToPath(import.meta.url));
const b = await chromium.launch({ channel: "chrome", headless: true });
const errs = [];
const state = (p) => p.evaluate(() => ({
  picked: [...document.querySelectorAll("[data-ai-picked]")].map((e) => e.getAttribute("data-place-ai")),
  open: [...document.querySelectorAll("[data-ai-open]")].map((e) => e.getAttribute("data-place-ai")),
  lines: document.querySelectorAll(".react-flow__edge").length,
  knows: [...document.querySelectorAll('[data-ai-picked] [data-ai-part="knows"] [data-ai-chip-box]')].map((e) => e.getAttribute("data-ai-chip-box")),
  model: document.querySelector("[data-ai-picked] [data-ai-model]")?.textContent ?? null,
}));
const shots = [
  { name: "one", url: "?c=one&edit" },
  { name: "one-picked", url: "?c=one&edit", pick: "narrator" },
  { name: "three-picked", url: "?c=three&edit", pick: "fortune" },
  { name: "cellar-picked", url: "?c=cellar&edit", pick: "cellar" },
  { name: "driving-picked", url: "?c=driving&edit", pick: "sister" },
  { name: "scam-picked", url: "?c=scam&edit", pick: "gran" },
  // Picked, then the three things that change on the block, done for real and read back.
  { name: "scam-picked-away", url: "?c=scam&edit", pick: "gran", steps: async (p, shoot) => {
    console.log("  picked, pointer away:", JSON.stringify(await state(p)));
    await p.locator('[data-place-ai="clerk"]').hover(); await p.waitForTimeout(700);
    console.log("  pointing at another:", JSON.stringify(await state(p)));
    await shoot("scam-picked-pointing-other");
    await p.mouse.move(8, 500); await p.waitForTimeout(500);
    await p.locator("[data-ai-picked] [data-ai-knows-add]").click(); await p.waitForTimeout(400);
    console.log("  list offers:", await p.evaluate(() => [...document.querySelectorAll("[data-ai-knows-pick]")].map((e) => e.textContent)));
    await shoot("scam-knows-list");
    await p.locator('[data-ai-knows-pick="card"]').click(); await p.waitForTimeout(900);
    await p.mouse.move(8, 500); await p.waitForTimeout(500);
    console.log("  after adding the card's lorebook:", JSON.stringify(await state(p)));
    await shoot("scam-knows-added");
    await p.locator('[data-ai-picked] [data-ai-chip-box="lore:card"]').hover(); await p.waitForTimeout(300);
    await p.locator('[data-ai-picked] [data-ai-knows-stop="lore:card"]').click(); await p.waitForTimeout(900);
    await p.mouse.move(8, 500); await p.waitForTimeout(400);
    console.log("  after taking it back:", JSON.stringify(await state(p)));
    await p.keyboard.press("Meta+z"); await p.waitForTimeout(700);
    console.log("  after one undo:", JSON.stringify(await state(p)));
    await p.locator("[data-ai-picked] button[data-ai-model]").click(); await p.waitForTimeout(500);
    console.log("  model sheet shown:", await p.locator("[data-ai-model-sheet]").count());
    await shoot("scam-model-sheet");
    await p.keyboard.press("Escape"); await p.waitForTimeout(300);
    await p.mouse.click(8, 500); await p.waitForTimeout(300);
    await p.locator('[data-place-ai="gran"]').click(); await p.waitForTimeout(300); await p.mouse.move(8, 500);
    await p.keyboard.press("Escape"); await p.waitForTimeout(400);
    console.log("  after Esc:", JSON.stringify(await state(p)));
    await p.locator('[data-place-ai="gran"]').click(); await p.waitForTimeout(300);
    await p.locator('[data-ai-open-settings="gran"]').click(); await p.waitForTimeout(900);
    console.log("  after Open on the block:", JSON.stringify(await state(p)), "settings form:", await p.locator("[data-ai-form]").count());
    await shoot("scam-settings-open");
  } },
  { name: "1984-picked", url: "?json=local/unperson.json&edit", pick: "voice:index.tsx:4562", file: "local/unperson.json" },
  { name: "1984-referee", url: "?json=local/unperson.json&edit", pick: "code:index.tsx:4562", file: "local/unperson.json" },
  { name: "1984-fit", url: "?json=local/unperson.json&edit", file: "local/unperson.json", fit: true },
  { name: "ubar-move", url: "?json=local/ubar.json&edit", hover: "code:brain.tsx:60", file: "local/ubar.json" },
  // The same board with more room than the Studio's centre has beside the assistant.
  { name: "one-wide", url: "?c=one&edit", pick: "narrator", w: 1900 },
  { name: "scam-wide", url: "?c=scam&edit", pick: "gran", w: 1900 },
];
for (const shot of shots) {
  if (only && !shot.name.startsWith(only)) continue;
  if (shot.file && !existsSync(join(here, shot.file))) { console.log(shot.name, "skipped: no", shot.file); continue; }
  const p = await b.newPage({ viewport: { width: shot.w ?? 1400, height: 900 }, deviceScaleFactor: 2 });
  p.on("pageerror", (e) => errs.push(`${shot.name}: ${String(e).slice(0, 300)}`));
  await p.goto(`http://localhost:${port}/${shot.url}`);
  await p.waitForSelector("#ready[data-n='1']", { state: "attached" });
  await p.waitForTimeout(3200);
  const shoot = (name) => p.screenshot({ path: `${out}/aiblocks2-${name}.jpg`, type: "jpeg", quality: 86 });
  let found = null;
  if (shot.fit) { const fit = p.locator('[data-zoom-fit], button[aria-label="Fit"], button[title*="Fit"]').first(); if (await fit.count()) { await fit.click(); await p.waitForTimeout(900); } else console.log("  no fit control found; the board opens fitted"); }
  if (shot.hover || shot.pick) {
    const block = p.locator(`[data-place-ai="${shot.hover ?? shot.pick}"]`).first();
    found = await block.count();
    if (found && shot.pick) { await block.click({ position: { x: 150, y: 14 } }); await p.mouse.move(8, 500); await p.waitForTimeout(900); }
    else if (found) { await block.hover(); await p.waitForTimeout(900); }
  }
  await shoot(shot.name);
  console.log(shot.name, "AI found", found, "AI blocks", await p.evaluate(() => document.querySelectorAll("[data-ai-block]").length), JSON.stringify(await state(p)));
  if (shot.steps) await shot.steps(p, shoot);
  await p.close();
}
console.log("errors", errs);
await b.close();
