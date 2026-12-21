import { useEffect, useRef } from "react";
import { BODY, CHIMNEYS, FIELD, FIRE, HOUSES, LAMP_TOP, MOON, PLACES, TALL, TREE, TREE_ART, TREE_GIFTS, WHEEL, depthScale, depthZ, inTree, maxY, placeAt, scene, treeHalf } from "./geometry";
import { sleighAt } from "./carry";
import { ROD_TIP, SPRITES, frameOf, spriteFor } from "./sprites";
import { World, type Agent } from "./world";
import { village } from "./village";
import "./snow-world.css";

/**
 * Draws the Mushies' village (world.ts) over the painted snowy night. The world thinks; this
 * only moves pictures: one small element per Mushie (its shadow, its picture, its emote),
 * footprints that fade, snowballs, snow puffs, the snowman, and the doorway
 * that lights up when someone knocks. The DOM is built once and updated with transforms and
 * opacity each frame, outside React, so nothing re-renders.
 *
 * It holds still for people who ask for less motion (one calm scene), while the tab is hidden,
 * and while the Feast Table scrolls (the backdrop gets .is-still).
 */
/** The campfire's flame tongues (em = one unit at the fire): x, width, height; layer b = the low bed of flame, o = outer red-orange, m = orange, i = the bright yellow heart. */
const FLAMES: { x: number; w: number; h: number; layer: "b" | "o" | "m" | "i" }[] = [
  { x: 0, w: 4.2, h: 1.6, layer: "b" },
  { x: -1.6, w: 1.1, h: 2.6, layer: "o" }, { x: 1.5, w: 1.1, h: 2.4, layer: "o" }, { x: 0, w: 1.7, h: 5, layer: "o" },
  { x: -0.8, w: 1.2, h: 3.6, layer: "m" }, { x: 0.85, w: 1.1, h: 3.2, layer: "m" }, { x: 0.05, w: 1.3, h: 4, layer: "m" },
  { x: -0.3, w: 0.8, h: 2.4, layer: "i" }, { x: 0.35, w: 0.75, h: 2.1, layer: "i" },
];

/** The ragged edge of fir boughs in front of a Mushie sitting in the tree: how far each tooth sticks up (0..1). */
const JAG = [0.1, 0.9, 0.35, 1, 0.2, 0.75, 0, 0.6];
// what belongs to the painting and not to the Mushies (the tree's sparkles and baubles, soot, blown snow, the
// sleigh) is drawn one to one on a page this many pixels to the unit, and grows only with the page
const PAINT = 9.5;

/** White marshmallow, golden as it toasts, dark brown if it caught fire. */
function toastColor(k: number): string {
  const mix = (a: number[], b: number[], f: number) => a.map((v, i) => Math.round(v + (b[i]! - v) * f));
  const white = [255, 248, 236], gold = [226, 168, 92], burnt = [62, 42, 34];
  const c = k < 0.7 ? mix(white, gold, k / 0.7) : mix(gold, burnt, Math.min(1, (k - 0.7) / 0.3));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

export function SnowWorld() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const world = new World();
    // for checking on the local site only (never in the real build): window.__xmasWorld
    if (import.meta.env.DEV) (window as unknown as { __xmasWorld?: World }).__xmasWorld = world;
    let W = el.clientWidth, H = el.clientHeight;
    // on resize, footprints are placed again (they are otherwise placed once)
    // a treat baked on the page: a few Mushies cheer
    const onBaked = () => world.cheer();
    window.addEventListener("christmas:baked", onBaked);
    const ro = new ResizeObserver(() => { W = el.clientWidth; H = el.clientHeight; printFor.length = 0; });
    ro.observe(el);

    // warm the pictures so a pose change never flashes
    for (const name of Object.keys(SPRITES)) { const img = new Image(); img.src = spriteFor(name).src; }
    { const img = new Image(); img.src = `/christmas/npc/tree-front-${scene}.webp`; }

    const make = (cls: string, parent: HTMLElement = el) => { const d = document.createElement("div"); d.className = cls; parent.appendChild(d); return d; };
    const printsLayer = make("sw-prints");
    const prints = Array.from({ length: 90 }, () => make("sw-print", printsLayer));
    // drawings in the snow and little snowball piles (a few at a time)
    const marks = Array.from({ length: 6 }, () => make("sw-mark", printsLayer));
    const markKey: string[] = [];
    // the doorways that light up at a knock
    const glows = HOUSES.map(({ box }) => {
      const g = make("sw-glow"), w = box.x1 - box.x0, h = box.y1 - box.y0;
      Object.assign(g.style, { left: `${box.x0 - w * 0.5}%`, bottom: `${((box.y0 - h * 0.25) / TALL) * 100}%`, width: `${w * 2}%`, height: `${((h * 1.5) / TALL) * 100}%` });
      return g;
    });
    // the campfire: a warm glow on the snow, stones and logs, and flames that sway (CSS only)
    const fire = make("sw-fire");
    // (Jack, Dec 4: the old fire, one painted picture tilting to and fro, looked fake. Now separate flame
    // tongues flicker on their own behind the logs, and embers drift up at random.)
    fire.innerHTML = '<i class="sw-fire__glow"></i><div class="sw-fire__flames"></div><img class="sw-fire__pit" src="/christmas/npc/campfire-pit.webp" alt="" draggable="false">';
    const fireGlow = fire.firstElementChild as HTMLElement;
    const flamesBox = fire.querySelector(".sw-fire__flames") as HTMLElement;
    const flames = FLAMES.map((f) => {
      const e = document.createElement("b");
      e.className = `sw-flame sw-flame--${f.layer}`;
      e.innerHTML = "<s></s>";
      e.style.left = `${f.x - f.w / 2}em`;
      e.style.width = e.style.height = `${f.w}em`;
      flamesBox.appendChild(e);
      return { e, f, p: [Math.random() * 9, Math.random() * 9, Math.random() * 9] };
    });
    const embers = Array.from({ length: 10 }, () => ({ e: make("sw-ember", fire), t: -1, life: 1, x: 0, vx: 0, vy: 0, sz: 1, ph: 0 }));
    let emberAt = 0;
    /** smooth wobble from three sine waves of unrelated speeds: never repeats in a way the eye catches */
    const wob = (t: number, p: number[], a: number, b: number, c: number) => (Math.sin(t * a + p[0]!) + Math.sin(t * b + p[1]!) * 0.6 + Math.sin(t * c + p[2]!) * 0.35) / 1.95;
    let fireT = -1;
    const drawFire = (t: number) => {
      // 30 times a second is plenty for a flicker (half the restyling of the page)
      if (t - fireT < 1 / 31 && t >= fireT) return;
      fireT = t;
      const wind = world.wind(); // the flames lean and the embers drift with a gust
      // clicked: the flames leap up and fall back, with a shower of sparks
      const flare = Math.max(0, 1 - (t - world.fireFlare) / 1.4) ** 2;
      if (flare > 0.4) emberAt = Math.min(emberAt, t + 0.03);
      for (const { e, f, p } of flames) {
        if (f.layer === "b") S(e, "transform", `scale(${r2(1 + 0.04 * wob(t, p, 3, 5, 8))}, ${r2((f.h / f.w) * (1 + 0.12 * wob(t, p, 4, 7, 11)))})`);
        else {
          const h = (f.h / f.w) * (1 + 0.2 * wob(t, p, 5.1, 8.3, 13.7)) * (1 + 0.65 * flare);
          S(e, "transform", `translateX(${r2(0.12 * wob(t, p, 3.1, 5.9, 9.4) + wind * 0.5)}em) skewX(${r2(7 * wob(t, p, 2.3, 3.7, 6.1) - wind * 16)}deg) scale(${r2(1 + 0.08 * wob(t, p, 4.7, 7.1, 11.3))}, ${r2(h)})`);
        }
      }
      S(fireGlow, "opacity", String(r2(Math.min(1, 0.8 + 0.2 * wob(t, [1, 2, 3], 7, 11, 17) + 0.3 * flare))));
      S(fireGlow, "transform", flare > 0.01 ? `scale(${r2(1 + 0.25 * flare)})` : "none");
      if (t > emberAt) {
        emberAt = t + 0.12 + Math.random() * 0.35;
        const s = embers.find((s) => s.t < 0 || t - s.t > s.life);
        if (s) Object.assign(s, { t, life: 1 + Math.random() * 1.3, x: (Math.random() - 0.5) * 2.4, vx: (Math.random() - 0.5) * 1.2, vy: 2.4 + Math.random() * 2, sz: 0.5 + Math.random() * 0.7, ph: Math.random() * 6 });
      }
      for (const s of embers) {
        if (s.t < 0) continue;
        const a = t - s.t, k = a / s.life;
        if (k >= 1 || k < 0) { S(s.e, "opacity", "0"); s.t = -1; continue; }
        S(s.e, "transform", `translate3d(${r2(s.x + (s.vx + wind * 3) * a + 0.25 * Math.sin(a * 6 + s.ph))}em, ${r2(-4.2 - s.vy * a)}em, 0) scale(${r2(s.sz * (1 - k * 0.6))})`);
        S(s.e, "opacity", String(r2(k < 0.1 ? k / 0.1 : 1 - k)));
      }
    };
    // chimney smoke: soft puffs that rise and drift
    const smokes: { el: HTMLDivElement; s: number }[] = [];
    for (const c of CHIMNEYS) {
      const sm = make("sw-smoke");
      smokes.push({ el: sm, s: c.s });
      sm.style.left = `${c.x}%`;
      sm.style.top = `${100 - (c.y / TALL) * 100}%`;
      sm.style.transform = `scale(${c.s})`;
      sm.innerHTML = "<i></i><i></i><i></i><i></i><i></i>";
    }
    // the shooting star: a bright head with a fading tail, drawn along its path from the world's clock
    // the lamp's light: a warm glow over the painted lamp that flares when you click it
    const lampGlow = make("sw-lampglow");
    if (LAMP_TOP) Object.assign(lampGlow.style, { left: `${LAMP_TOP.x}%`, top: "auto", bottom: `${((LAMP_TOP.y - 3.5) / TALL) * 100}%`, zIndex: String(depthZ(LAMP_TOP.ground) + 2) });
    const SVGNS = "http://www.w3.org/2000/svg";
    // a gust is shown the way real wind shows: snow carried on it, and loose snow lifted off the ground
    // in low drifting veils (drawn curls of wind looked like cartoon lines floating in the air: Jack, Dec 5)
    const drifts = Array.from({ length: 6 }, () => ({ e: make("sw-drift"), t0: -1, life: 1, x: 0, y: 0, vx: 0, w: 1 }));
    let driftAt = 0;
    const gustFlakes = Array.from({ length: 36 }, () => ({ e: make("sw-gust-flake"), t0: -1, life: 1, x: 0, y: 0, vx: 0, ph: 0, sz: 1 }));
    let flakeAcc = 0, lastWindT = -1, lastPageWind = 0;
    const drawWind = () => {
      const t = world.t, wind = world.wind(), dir = world.gust?.dir ?? 1, unit = H / TALL;
      const dt = lastWindT < 0 ? 0 : Math.min(0.1, Math.max(0, t - lastWindT));
      lastWindT = t;
      // the snow over the whole page and the garland's ornaments go with it too (only while it changes)
      const wv = Math.round(wind * 50) / 50;
      if (wv !== lastPageWind) {
        lastPageWind = wv;
        const decor = document.querySelector<HTMLElement>(".christmas-page-decor");
        if (decor) decor.style.setProperty("--xmas-wind", String(wv));
      }
      // clicked: a flare of the lamp's light
      const lf = Math.max(0, 1 - (t - world.lampFlare) / 1.3);
      S(lampGlow, "opacity", String(r2(lf)));
      S(lampGlow, "transform", `translate(-50%, 50%) scale(${r2(0.7 + 0.5 * lf)})`);
      // the smoke leans away from the wind
      for (const sm of smokes) S(sm.el, "transform", `scale(${sm.s}) skewX(${r2(-wind * 32)}deg)`);
      // loose snow lifted off the ground: faint veils that drift low along the snow, stretching as they go
      if (Math.abs(wind) > 0.45 && t > driftAt) {
        driftAt = t + 0.6 + Math.random() * 0.8;
        const d = drifts.find((d) => d.t0 < 0 || t - d.t0 > d.life);
        if (d) Object.assign(d, { t0: t, life: 2.6 + Math.random() * 1.6, x: dir > 0 ? Math.random() * 60 : 40 + Math.random() * 60, y: FIELD.minY + Math.random() * 30, vx: dir * (5 + Math.random() * 4), w: 0.8 + Math.random() * 0.7 });
      }
      for (const d of drifts) {
        if (d.t0 < 0) continue;
        const a = t - d.t0, k = a / d.life;
        if (k >= 1 || k < 0) { S(d.e, "opacity", "0"); d.t0 = -1; continue; }
        S(d.e, "transform", `translate3d(${r2(px(d.x + d.vx * a))}px, ${r2(py(d.y + a * 0.6))}px, 0) scale(${r2(d.w * unit / PAINT * (1 + k * 0.6))}, ${r2(unit / PAINT)})`);
        S(d.e, "opacity", String(r2(Math.sin(Math.PI * k) * 0.55 * Math.min(1, Math.abs(wind) * 1.5))));
      }
      // snow streaming past on the wind
      flakeAcc += Math.abs(wind) * 16 * dt;
      while (flakeAcc >= 1) {
        flakeAcc -= 1;
        const f = gustFlakes.find((f) => f.t0 < 0 || t - f.t0 > f.life);
        if (f) Object.assign(f, { t0: t, life: 2 + Math.random() * 1.4, x: Math.random() * 100, y: 2 + Math.random() * TALL * 0.7, vx: dir * (7 + Math.random() * 6), ph: Math.random() * 6, sz: 0.5 + Math.random() * 0.7 });
      }
      for (const f of gustFlakes) {
        if (f.t0 < 0) continue;
        const a = t - f.t0, k = a / f.life;
        if (k >= 1 || k < 0) { S(f.e, "opacity", "0"); f.t0 = -1; continue; }
        S(f.e, "transform", `translate3d(${r2(px(f.x + f.vx * a))}px, ${r2(py(f.y - a * 1.5 + 1.4 * Math.sin(a * 2.2 + f.ph)))}px, 0) scale(${r2(f.sz * Math.max(1, unit / PAINT))})`);
        S(f.e, "opacity", String(r2(Math.min(1, k * 5, (1 - k) * 3) * 0.9)));
      }
      return wind;
    };
    // golden sparkles that twinkle over the tree, one after another, when you click it
    const onTree = () => { const y = TREE_ART.foot + Math.random() * (TREE_ART.top - TREE_ART.foot); return { x: TREE_ART.x + (Math.random() * 2 - 1) * treeHalf(y) * 0.85, y }; };
    const sparkles = Array.from({ length: 24 }, (_, i) => ({ e: make("sw-sparkle"), ...onTree(), delay: i * 0.05 + Math.random() * 0.25, sz: 0.6 + Math.random() * 0.9 }));
    // its little lights take turns to shine
    const lights = Array.from({ length: 16 }, () => {
      const e = make("sw-light"), at = onTree();
      Object.assign(e.style, { left: `${at.x}%`, bottom: `${(at.y / TALL) * 100}%`, animationDelay: `${-Math.random() * 6}s`, animationDuration: `${2.6 + Math.random() * 3}s` });
      return e;
    });
    void lights;
    // (they twinkle in front of a Mushie sitting in the tree, and of the tree's own picture drawn over one behind it)
    for (const s of sparkles) s.e.style.zIndex = String(depthZ(TREE.y) + 2);
    let sparkleFor = -99;
    // soot from a chimney somebody went down: dark puffs that rise and fade
    const sootEls = Array.from({ length: 7 }, () => make("sw-soot"));
    const drawSoot = () => {
      const st = world.soot, k0 = st ? world.t - st.t : 9, unit = H / TALL;
      sootEls.forEach((e, i) => {
        const k = (k0 - i * 0.05) / 1.3;
        if (!st || k < 0 || k > 1) { S(e, "opacity", "0"); return; }
        const c = CHIMNEYS[st.i]!;
        S(e, "transform", `translate3d(${r2(px(c.x) + Math.sin(i * 2.4) * k * 4.5 * unit)}px, ${r2(py(c.y + 1 + k * (7 + (i % 3) * 2)))}px, 0) scale(${r2((0.5 + k * 1.3) * Math.max(1, unit / PAINT))})`);
        S(e, "opacity", String(r2((1 - k) * 0.85)));
      });
    };
    const drawSparkles = () => {
      const k0 = world.t - world.treeSparkle;
      if (k0 > 2.4 && sparkleFor === world.treeSparkle) return;
      sparkleFor = world.treeSparkle;
      const unit = H / TALL;
      for (const s of sparkles) {
        const k = (k0 - s.delay) / 1.1;
        if (k < 0 || k > 1) { S(s.e, "opacity", "0"); continue; }
        S(s.e, "transform", `translate3d(${r2(px(s.x))}px, ${r2(py(s.y + k * 1.5))}px, 0) scale(${r2(s.sz * Math.sin(Math.PI * k) * Math.max(1, unit / PAINT))}) rotate(${r2(k * 90)}deg)`);
        S(s.e, "opacity", String(r2(Math.sin(Math.PI * k))));
      }
    };
    // the snow bunny (sitting or mid-hop; the pictures face right)
    const bunny = make("sw-bunny");
    bunny.innerHTML = '<i class="sw-shadow"></i><img alt="" draggable="false">';
    const bunnyImg = bunny.querySelector("img")!, bunnyShadow = bunny.querySelector("i")!;
    let bunnySrc = "";
    const drawBunny = () => {
      const b = world.bunny;
      if (!b || b.alpha <= 0.01) { S(bunny, "opacity", "0"); return; }
      const unit = H / TALL, d = depthScale(b.y);
      const src = b.hop ? "/christmas/npc/bunny-hop.webp" : "/christmas/npc/bunny-sit.webp";
      if (src !== bunnySrc) { bunnySrc = src; bunnyImg.src = src; }
      const h = BODY * unit * 0.55, w = h * (b.hop ? 213 / 152 : 131 / 152);
      S(bunnyImg, "height", `${r2(h)}px`);
      S(bunnyImg, "width", `${r2(w)}px`);
      S(bunnyImg, "left", `${r2(-w / 2)}px`);
      S(bunnyImg, "transform", `translateY(${r2(-b.lift * BODY * unit * 0.5)}px) scaleX(${b.dir})`);
      S(bunnyShadow, "width", `${r2(w * 0.7)}px`);
      S(bunnyShadow, "height", `${r2(w * 0.15)}px`);
      S(bunnyShadow, "opacity", String(r2(Math.max(0.2, 1 - b.lift * 1.5))));
      S(bunny, "transform", `translate3d(${r2(px(b.x))}px, ${r2(py(b.y))}px, 0) scale(${r2(d)})`);
      S(bunny, "zIndex", String(depthZ(b.y)));
      S(bunny, "opacity", String(r2(b.alpha)));
    };
    // baubles the Mushies hang on the tree (they fade in and stay; the oldest goes when a thirteenth is hung)
    const baubleEls = Array.from({ length: 12 }, () => make("sw-bauble"));
    const baubleFor: (object | undefined)[] = [];
    const drawBaubles = () => {
      const unit = H / TALL;
      baubleEls.forEach((e, i) => {
        const b = world.baubles[i];
        if (!b) { S(e, "opacity", "0"); baubleFor[i] = undefined; return; }
        if (baubleFor[i] !== b) {
          baubleFor[i] = b;
          e.className = `sw-bauble sw-bauble--c${b.c}`;
          S(e, "zIndex", String(depthZ(TREE_ART.foot)));
        }
        S(e, "transform", `translate3d(${r2(px(b.x))}px, ${r2(py(b.y))}px, 0) scale(${r2(unit / PAINT)})`);
        S(e, "opacity", String(r2(Math.min(1, (world.t - b.t) / 0.5))));
      });
    };
    // Santa's sleigh: a dark silhouette (reindeer ahead, the sleigh behind) gliding across the sky past the moon, bobbing
    const sleighEl = document.createElementNS(SVGNS, "svg");
    sleighEl.setAttribute("class", "sw-sleigh");
    sleighEl.setAttribute("viewBox", "0 0 130 42");
    sleighEl.innerHTML =
      // the sleigh with Santa, and its runner
      '<path d="M6 16 L30 16 Q38 16 38 24 L36 29 L10 29 Q4 29 6 16 Z"/><circle cx="21" cy="11" r="5"/><path d="M14 9 L22 3 L28 9 Z"/>' +
      '<path d="M3 33 Q22 37 40 31" fill="none" stroke-width="2.2" stroke-linecap="round"/>' +
      // the reins
      '<path d="M38 21 L64 19 L96 18" fill="none" stroke-width="1" />' +
      // two reindeer: body, neck and head, legs mid-leap, antlers
      [62, 94].map((x) => `<ellipse cx="${x + 8}" cy="20" rx="10" ry="4.6"/><path d="M${x + 15} 18 L${x + 21} 10 L${x + 25} 11 L${x + 22} 15 Z"/>` +
        `<path d="M${x + 2} 23 L${x - 4} 30 M${x + 5} 23 L${x + 1} 31 M${x + 13} 23 L${x + 19} 30 M${x + 15} 22 L${x + 22} 27" fill="none" stroke-width="2" stroke-linecap="round"/>` +
        `<path d="M${x + 21} 10 L${x + 19} 4 M${x + 20} 7 L${x + 16} 5 M${x + 22} 9 L${x + 25} 3" fill="none" stroke-width="1.3" stroke-linecap="round"/>`).join("");
    el.appendChild(sleighEl);
    const drawSleigh = () => {
      const sl = world.sleigh;
      if (!sl) { S(sleighEl as unknown as HTMLElement, "opacity", "0"); return; }
      const k = (world.t - sl.t0) / sl.dur, unit = H / TALL;
      const at = sleighAt(world), x = at.x, y = at.y + Math.sin(world.t * 5) * 0.4;
      const s = unit * 0.77 / PAINT;
      S(sleighEl as unknown as HTMLElement, "transform", `translate3d(${r2(px(x))}px, ${r2(py(y))}px, 0) scale(${r2(s)}) rotate(${r2(-5 + Math.sin(world.t * 5) * 2)}deg)`);
      S(sleighEl as unknown as HTMLElement, "opacity", String(r2(Math.min(1, k * 6, (1 - k) * 6) * 0.9)));
    };
    // northern lights now and then: soft green and teal ribbons high in the sky that fade in, waver and fade away
    const AURORA = [{ x: 30, y: 88, w: 46, r: -6, c: 0 }, { x: 58, y: 92, w: 40, r: 4, c: 1 }, { x: 82, y: 86, w: 38, r: -3, c: 0 }];
    const aurora = AURORA.map((b) => {
      const e = make(`sw-aurora sw-aurora--c${b.c}`);
      e.style.left = `${b.x - b.w / 2}%`;
      e.style.top = `${100 - b.y - 5}%`;
      e.style.width = `${b.w}%`;
      return { e, b, ph: Math.random() * 6 };
    });
    let auroraAt = 40 + Math.random() * 60;
    const drawAurora = () => {
      const t = world.t, k = (t - auroraAt) / 32;
      if (k > 1) auroraAt = t + 200 + Math.random() * 160;
      for (const { e, b, ph } of aurora) {
        if (k < 0 || k > 1) { S(e, "opacity", "0"); continue; }
        const env = Math.sin(Math.PI * k);
        S(e, "opacity", String(r2(env * (0.55 + 0.25 * Math.sin(t * 0.7 + ph)))));
        S(e, "transform", `translateX(${r2(Math.sin(t * 0.25 + ph) * 12)}px) rotate(${b.r}deg) scale(1, ${r2(1 + 0.25 * Math.sin(t * 0.5 + ph))}) skewX(${r2(Math.sin(t * 0.33 + ph) * 8)}deg)`);
      }
    };
    // Santa's present floating down on a little parachute, then lying on the snow until it is opened
    const giftEl = make("sw-gift");
    giftEl.innerHTML = '<i class="sw-gift__chute"></i><img alt="" draggable="false">';
    const giftImg = giftEl.querySelector("img")!, chute = giftEl.querySelector("i")!;
    const GIFTS = ["red", "gold", "green", "blue", "purple"];
    const drawGift = () => {
      const g = world.gift;
      if (!g) { S(giftEl, "opacity", "0"); return; }
      const src = `/christmas/gift-${GIFTS[g.color]}.webp`;
      if (giftImg.getAttribute("src") !== src) giftImg.src = src;
      const unit = H / TALL, d = depthScale(g.y);
      const sway = g.landed ? 0 : Math.sin(world.t * 2.2) * 6;
      S(giftEl, "transform", `translate3d(${r2(px(g.x) + sway * unit * 0.15)}px, ${r2(py(g.y) - g.h * unit)}px, 0) scale(${r2(d * unit / 7)}) rotate(${r2(sway)}deg)`);
      S(giftEl, "zIndex", String(depthZ(g.y) + 1));
      S(chute, "opacity", g.landed ? "0" : "1");
      S(giftEl, "opacity", String(r2(g.opened >= 0 ? Math.max(0, 1 - (world.t - g.opened) / 0.6) : 1)));
    };
    const star = make("sw-star");
    star.innerHTML = "<i></i>";
    const snowman = make("sw-snowman");
    const smBottom = make("sw-snowball-big sw-snowman__ball", snowman);
    const smMid = make("sw-snowball-big sw-snowman__ball", snowman);
    const smTop = make("sw-snowball-big sw-snowman__ball sw-snowman__head", snowman);
    const smImg = document.createElement("img");
    smImg.alt = ""; smImg.draggable = false; smImg.className = "sw-snowman__img";
    snowman.appendChild(smImg);
    const rolling = make("sw-snowball-big sw-rolling");
    const balls = Array.from({ length: 16 }, () => make("sw-ball")); // a fight and a few tosses at once
    const atYou = new Set<(typeof world.balls)[number]>(); // snowballs thrown right at you, still in the air

    const views = world.agents.map(() => {
      const box = make("sw-a");
      const shadow = make("sw-shadow", box);
      const img = document.createElement("img");
      img.alt = ""; img.draggable = false; img.className = "sw-img"; img.decoding = "async";
      box.appendChild(img);
      const emote = document.createElement("span");
      emote.className = "sw-emote";
      box.appendChild(emote);
      // a roasting stick with a marshmallow on the end (only shown by the campfire)
      const stick = make("sw-stick", box);
      // its name tag, shown while the pointer is over it or its card is open
      const tag = document.createElement("span");
      tag.className = "sw-tag";
      box.appendChild(tag);
      // (its fishing line, and the tree's own picture drawn over it while it sits behind the star: made when first needed)
      return { box, shadow, img, emote, stick, tag, pose: "", emoteText: "", stickOn: false, tagCls: "", line: null as HTMLDivElement | null, front: null as HTMLDivElement | null };
    });
    world.agents.forEach((a, i) => { views[i]!.tag.textContent = a.p.name; });
    // the page asks here which Mushie is under the pointer (the village itself sits behind the page and gets no clicks)
    village.world = world;
    village.still = reduce;
    village.hit = (x, y) => {
      let best = -1, front = -Infinity;
      world.agents.forEach((a, i) => {
        if (a.home || a.alpha < 0.5 || a.held) return;
        const r = views[i]!.img.getBoundingClientRect(), pad = 4;
        // the middle of the picture (its edges are mostly clear space round the Mushie)
        const inX = x >= r.left + r.width * 0.15 - pad && x <= r.right - r.width * 0.15 + pad, inY = y >= r.top - pad && y <= r.bottom + pad;
        if (inX && inY && -a.y > front) { front = -a.y; best = i; }
      });
      return best;
    };
    village.rectOf = (id) => views[id]?.img.getBoundingClientRect() ?? null;
    village.snowAt = (x, y) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      const X = ((x - r.left) / r.width) * 100, Y = ((r.bottom - y) / r.height) * TALL;
      return X > FIELD.minX && X < FIELD.maxX && Y > 0 && Y < maxY(X) + 1 ? { x: X, y: Y } : null;
    };
    village.at = (x, y) => {
      const r = el.getBoundingClientRect();
      return r.width && r.height ? { x: ((x - r.left) / r.width) * 100, y: ((r.bottom - y) / r.height) * TALL } : null;
    };
    village.thing = (x, y) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      const X = ((x - r.left) / r.width) * 100, pct = ((r.bottom - y) / r.height) * 100, Y = (pct / 100) * TALL;
      const near = (p: { x: number; y: number }, w: number, below: number, above: number) => Math.abs(X - p.x) * r.width / 100 < (w * r.height) / TALL && Y > p.y - below && Y < p.y + above;
      // Santa's sleigh while it flies: a click drops a present
      if (world.sleigh && near(sleighAt(world), 14, 6, 6)) return "sleigh";
      const bn = world.bunny;
      if (bn && bn.alpha > 0.5 && near(bn, 4, 1, 6 + bn.lift * 3)) return "bunny";
      if (near(FIRE, 6, 2, 8)) return "fire";
      const sm = world.snowman;
      if (sm && sm.stage >= 3 && !sm.broken && near(sm, 5, 1, 11)) return "snowman";
      // the presents painted under the tree (they lie inside the tree's outline, so they are asked first). On a phone they
      // are a thin strip: a finger is given 36px of height, most of the extra below them, on the snow
      const room = Math.max(0, 36 - ((TREE_GIFTS[3] - TREE_GIFTS[1]) * r.height) / 100) * (100 / r.height);
      if (X > TREE_GIFTS[0] && X < TREE_GIFTS[2] && pct > TREE_GIFTS[1] - room * 0.7 && pct < TREE_GIFTS[3] + room * 0.3) return "gifts";
      // the four places: all of their outline (the wheel stands in front of the tree)
      if (Y > WHEEL.y - 1) { const p = placeAt(X, pct); if (p) return p === "wishes" ? "tree" : p; }
      if (inTree(X, Y)) return "tree";
      // the lamp post: its light flares; the moon: a shooting star crosses the sky
      if (LAMP_TOP && near(LAMP_TOP, 4, LAMP_TOP.y - LAMP_TOP.ground, 1)) return "lamp";
      if (Math.hypot(((X - MOON.x) * r.width) / r.height * (TALL / 100), Y - MOON.y) < MOON.r) return "moon";
      return null;
    };
    const unhook = () => {
      document.querySelector<HTMLElement>(".christmas-page-decor")?.style.removeProperty("--xmas-wind"); if (village.world === world) { village.world = null; village.hit = null; village.thing = null; village.snowAt = null; village.at = null; village.rectOf = null; village.tag = -1; } };

    const px = (x: number) => (x / 100) * W;
    const py = (y: number) => H - (y / TALL) * H;
    const r2 = (n: number) => Math.round(n * 100) / 100;

    // writes a style only when it changed: most things hold still most frames, and every write
    // makes the browser check the page again (this halved the cost on slow computers)
    const written = new WeakMap<HTMLElement, Record<string, string>>();
    const S = (el: HTMLElement, prop: string, value: string) => {
      let c = written.get(el);
      if (!c) { c = {}; written.set(el, c); }
      if (c[prop] === value) return;
      c[prop] = value;
      if (prop.startsWith("--")) el.style.setProperty(prop, value);
      else (el.style as unknown as Record<string, string>)[prop] = value;
    };
    const printFor: (object | undefined)[] = [];
    let snowmanKey = "";

    const draw = () => {
      const unit = H / TALL; // in pixels
      const k0 = (BODY * unit) / SPRITES.walk_a!.h; // picture scale for a Mushie at the front
      S(fire, "transform", `translate3d(${r2(px(FIRE.x))}px, ${r2(py(FIRE.y))}px, 0)`);
      S(fire, "fontSize", `${r2(depthScale(FIRE.y) * unit)}px`); // the fire's parts are sized in em = one unit
      S(fire, "zIndex", String(depthZ(FIRE.y)));
      drawFire(world.t);
      if (!reduce) drawWind();
      drawSparkles();
      drawSoot();
      drawBunny();
      drawBaubles();
      drawGift();
      if (!reduce) { drawSleigh(); drawAurora(); }
      world.agents.forEach((a: Agent, i) => {
        const v = views[i]!;
        if (a.home || a.alpha <= 0.01) { S(v.box, "opacity", "0"); return; }
        // (a waving arm is two pictures in turn; no two Mushies wave in step)
        const pose = frameOf(a.pose, world.t + i * 0.13);
        const sp = spriteFor(pose);
        // the picture's size only changes with the pose; distance is a cheap scale on the whole box
        const w = r2(sp.w * k0), h = r2(sp.h * k0);
        if (v.pose !== pose) { v.pose = pose; v.img.src = sp.src; v.img.style.transformOrigin = sp.origin; }
        S(v.img, "width", `${w}px`);
        S(v.img, "height", `${h}px`);
        const flip = a.face * sp.face;
        S(v.img, "left", `${r2(-w / 2 + sp.dx * w * flip)}px`);
        S(v.img, "transform", `translateY(${r2(-a.lift * BODY * unit + (sp.dy ?? 0) * h)}px) rotate(${r2(a.rot)}deg) scale(${r2(flip * a.sx)}, ${r2(a.sy)})`);
        S(v.box, "transform", `translate3d(${r2(px(a.x))}px, ${r2(py(a.y))}px, 0) scale(${r2(depthScale(a.y))})`);
        // (one showing its name tag is drawn in front, so the tag is never hidden behind a neighbour)
        S(v.box, "zIndex", String(a.held ? 1992 : village.tag === i ? 1989 : depthZ(a.y)));
        S(v.box, "opacity", String(r2(a.alpha)));
        // a soft shadow under the feet: wider for lying poses, fainter in the air
        const sw = r2(Math.max(w * sp.shadow, 10));
        S(v.shadow, "width", `${sw}px`);
        S(v.shadow, "height", `${r2(sw * 0.22)}px`);
        // (none for one sitting up on a roof or the moon; hanging from your pointer it shows where it would land)
        S(v.shadow, "opacity", String(r2(a.aloft && !a.held && a.lift > 1.2 ? 0 : Math.max(a.held ? 0.4 : 0.15, 1 - a.lift * 3))));
        // the marshmallow stick, held out towards the fire, the marshmallow going from white to golden (or black)
        const on = a.stick >= 0;
        if (on !== v.stickOn) { v.stickOn = on; S(v.stick, "display", on ? "block" : "none"); }
        if (on) {
          // held in its paws (in front of its chest), the tip out over the fire; raised to its mouth to eat
          const up = a.stickUp;
          S(v.stick, "width", `${r2(w * (0.7 - up * 0.36))}px`);
          S(v.stick, "bottom", `${r2(h * (0.2 + up * 0.1) + a.lift * BODY * unit)}px`);
          S(v.stick, "transform", `translateX(${r2(a.face * w * 0.1)}px) scaleX(${a.face}) rotate(${Math.round(16 - up * 80)}deg)`);
          S(v.stick, "--toast", toastColor(Math.round(a.stick * 20) / 20)); // (20 shades: no restyle every frame)
          S(v.stick, "--flame", a.stick > 0.92 && a.stickUp === 0 ? "1" : "0");
          S(v.stick, "--char", a.stick > 0.85 ? "1" : "0");
        }
        const text = a.pose === "sleep" ? "z" : a.emote ?? "";
        if (text !== v.emoteText) {
          v.emoteText = text;
          v.emote.textContent = text;
          v.emote.className = `sw-emote ${text === "z" ? "sw-emote--z" : text ? "sw-emote--pop" : ""}`;
        }
        if (text) S(v.emote, "bottom", `${Math.round(h + 4 + a.lift * BODY * unit)}px`); // (whole pixels: no restyle for a hair's breadth)
        // its name tag (hover, or its card open)
        const tagOn = village.tag === i;
        const cls = tagOn ? "sw-tag sw-tag--on" : "sw-tag";
        if (cls !== v.tagCls) { v.tagCls = cls; v.tag.className = cls; }
        if (tagOn) S(v.tag, "bottom", `${Math.round(h + (text ? 24 : 6) + a.lift * BODY * unit)}px`); // (whole pixels)
        // inside something (the boughs of the tree, a chimney): nothing of it is drawn below that line
        const ds = depthScale(a.y), tk = a.tuck;
        if (!tk) S(v.box, "clipPath", "none");
        else {
          const yl = r2(((a.y - tk.y) * unit) / ds); // the line in the box's own pixels (up is minus)
          let edge = "";
          if (tk.jag) {
            // ragged like fir boughs; the teeth stay where they are on the painting while it moves
            const tw = (0.85 * unit) / ds, x0 = px(a.x) / ds, half = BODY * unit * 0.9;
            for (let n = Math.ceil((x0 + half) / tw); n * tw > x0 - half; n--) edge += `, ${r2(n * tw - x0)}px ${r2(yl + ((JAG[((n % 8) + 8) % 8]! - 0.5) * 1.3 * unit) / ds)}px`;
          }
          S(v.box, "clipPath", `polygon(-999px -9999px, 999px -9999px, 999px ${yl}px${edge}, -999px ${yl}px)`);
        }
        // behind the tip of the tree and its star: the tree's own picture is drawn over it (only round where it is)
        if (a.behind) {
          const cut = PLACES.wishes.cut!;
          if (!v.front) {
            v.front = make("sw-front");
            Object.assign(v.front.style, { left: `${cut[0]}%`, top: `${100 - cut[3]}%`, width: `${cut[2] - cut[0]}%`, height: `${cut[3] - cut[1]}%`, backgroundImage: `url(/christmas/npc/tree-front-${scene}.webp)` });
          }
          const bw = ((cut[2] - cut[0]) / 100) * W, bh = ((cut[3] - cut[1]) / 100) * H;
          const cx = px(a.x) - (cut[0] / 100) * W, fy = py(a.y) - a.lift * BODY * unit * ds - ((100 - cut[3]) / 100) * H, rad = BODY * unit * ds;
          S(v.front, "display", "block");
          S(v.front, "zIndex", String(depthZ(a.y) + 1));
          S(v.front, "clipPath", `inset(${r2(Math.max(0, fy - rad * 1.4))}px ${r2(Math.max(0, bw - cx - rad))}px ${r2(Math.max(0, bh - fy - rad * 0.6))}px ${r2(Math.max(0, cx - rad))}px)`);
        } else if (v.front) S(v.front, "display", "none");
        // fishing from the moon: the line hangs from the tip of the rod (the picture is turned and squashed about its seat)
        const ln = a.line;
        if (ln) {
          if (!v.line) { v.line = make("sw-line", v.box); v.line.innerHTML = "<b></b>"; }
          const q = (a.rot * Math.PI) / 180, dx = flip * a.sx * ROD_TIP.x * w, dy = -a.sy * ROD_TIP.y * h;
          S(v.line, "display", "block");
          S(v.line, "transform", `translate(${r2(dx * Math.cos(q) - dy * Math.sin(q))}px, ${r2(-a.lift * BODY * unit + dx * Math.sin(q) + dy * Math.cos(q))}px) rotate(${r2(ln.sway)}deg)`);
          S(v.line, "--len", `${r2(ln.len * BODY * unit)}px`);
          S(v.line, "--star", String(r2(ln.star)));
          S(v.line, "fontSize", `${r2(BODY * unit * 0.3)}px`);
        } else if (v.line) S(v.line, "display", "none");
      });
      // footprints fade out (placed once, then only their fading changes)
      prints.forEach((p, i) => {
        const fp = world.prints[i];
        if (!fp) { S(p, "opacity", "0"); printFor[i] = undefined; return; }
        const life = 10;
        S(p, "opacity", String(Math.round(Math.max(0, 1 - (world.t - fp.t) / life) * 0.9 * 20) / 20));
        if (printFor[i] !== fp) {
          printFor[i] = fp;
          const s = depthScale(fp.y);
                    const off = (fp.side ? 3 : -3) * s;
          S(p, "transform", `translate3d(${r2(px(fp.x) + off * fp.face)}px, ${r2(py(fp.y) + (fp.side ? 1.5 : -1.5) * s)}px, 0) scale(${r2(s)})`);
        }
      });
      // drawings and piles: they appear as they are made and fade out over their last few seconds
      marks.forEach((el, i) => {
        const m = world.marks[i];
        if (!m) { S(el, "opacity", "0"); markKey[i] = ""; return; }
        const s = depthScale(m.y);
        const key = `${m.kind}|${m.kind === "pile" ? m.n : ""}|${r2(m.x)}|${r2(m.y)}|${W}|${H}`;
        if (markKey[i] !== key) {
          markKey[i] = key;
          el.className = `sw-mark sw-mark--${m.kind}${m.kind === "pile" ? ` sw-mark--n${Math.min(6, m.n)}` : ""}`;
          el.textContent = m.kind === "heart" ? "♡" : m.kind === "star" ? "☆" : m.kind === "smile" ? "☺" : "";
          // a drawing lies flat on the ground, so it is squashed in depth; a pile stands up
          const k = r2(s * unit / 7);
          S(el, "transform", `translate3d(${r2(px(m.x))}px, ${r2(py(m.y))}px, 0) scale(${k}, ${m.kind === "pile" ? k : r2(k * 0.42)})`);
          S(el, "zIndex", String(depthZ(m.y)));
        }
        const age = world.t - m.t;
        const fade = Math.max(0, Math.min(1, (70 - age) / 8));
        S(el, "opacity", String(Math.round((m.kind === "pile" ? 1 : Math.min(1, m.n * 1.2)) * fade * 20) / 20));
      });
      // the snowman (rebuilt only when it grows, breaks, or the page is resized)
      const s = world.snowman;
      if (!s || (s.stage === 0 && !s.rolling)) S(snowman, "opacity", "0");
      else {
        S(snowman, "opacity", s.broken ? String(Math.round(Math.max(0, 1 - (world.t - s.brokenAt) / 18) * 20) / 20) : "1");
        const key = `${s.x}|${s.y}|${s.stage}|${s.broken}|${W}|${H}`;
        if (key !== snowmanKey) {
          snowmanKey = key;
          const d = depthScale(s.y);
          snowman.style.transform = `translate3d(${px(s.x)}px, ${py(s.y)}px, 0)`;
          snowman.style.zIndex = String(depthZ(s.y));
          // sizes in pixels: bottom, middle and head balls, about as tall as a Mushie
          const b1 = 3.6 * d * unit, b2 = 2.7 * d * unit, b3 = 1.95 * d * unit;
          const place = (el: HTMLDivElement, show: boolean, rad: number, x: number, y: number, rot = 0) => {
            el.style.display = show ? "block" : "none";
            if (!show) return;
            el.style.width = el.style.height = `${rad * 2}px`;
            el.style.transform = `translate(${x - rad}px, ${-y - rad * 2}px) rotate(${rot}deg)`;
          };
          const painted = s.broken || s.stage >= 3;
          smImg.style.display = painted ? "block" : "none";
          if (painted) {
            // finished: about as tall as a Mushie; knocked over: its pieces lie spread in the snow
            const hgt = (s.broken ? 0.62 : 1.02) * BODY * d * unit;
            const src = s.broken ? "/christmas/npc/snowman-broken.webp" : "/christmas/npc/snowman.webp";
            if (smImg.getAttribute("src") !== src) smImg.src = src;
            const wid = hgt * (s.broken ? 359 / 160 : 205 / 300);
            smImg.style.height = `${hgt}px`;
            smImg.style.width = `${wid}px`;
            smImg.style.left = `${-wid / 2}px`;
          }
          place(smBottom, !painted && s.stage >= 1, b1, 0, 0);
          place(smMid, !painted && s.stage >= 2, b2, 0, b1 * 1.7);
          place(smTop, false, b3, 0, 0);
        }
      }
      // clicked: it wobbles on its base and settles
      if (s && !s.broken && s.stage >= 3) {
        const k = world.t - world.snowmanWobble;
        S(smImg, "transform", k < 2 ? `rotate(${r2(7 * Math.exp(-2.6 * k) * Math.sin(k * 13))}deg)` : "none");
      }
      if (s?.rolling) {
        const d = depthScale(s.rolling.y);
        const r = s.rolling.r * d * unit;
        S(rolling, "opacity", "1");
        // (a 100 px ball scaled to size: growing it by width and height made the browser lay out the page every frame)
        S(rolling, "transform", `translate3d(${r2(px(s.rolling.x) - 50)}px, ${r2(py(s.rolling.y) - r - 50)}px, 0) scale(${r2((r * 2) / 100)}) rotate(${r2(s.rolling.x * 40)}deg)`);
        S(rolling, "zIndex", String(depthZ(s.rolling.y) + 1));
      } else S(rolling, "opacity", "0");
      // a snowball thrown right at you splats on the screen, slides a little and fades
      // (each one is noted while it flies and splats once it has landed, however slow the frames)
      for (const ball of world.balls) if (ball.y1 < FIELD.minY - 5) atYou.add(ball);
      for (const ball of atYou) {
        if (!world.balls.includes(ball) || ball.done) {
          atYou.delete(ball);
          const r = el.getBoundingClientRect();
          const sx = r.left + (ball.x1 / 100) * r.width, sy = window.innerHeight * (0.72 + Math.random() * 0.12);
          // only if you could see the one who threw it (scrolled up, the village is behind the cards)
          const from = document.elementFromPoint(r.left + (ball.x0 / 100) * r.width, r.bottom - (ball.y0 / TALL) * r.height - 20);
          const seen = from instanceof HTMLElement && from.dataset.seeThrough !== undefined;
          if (seen && sx > 0 && sx < window.innerWidth) {
            const sp = document.createElement("div");
            sp.className = "sw-splat";
            sp.style.left = `${Math.round(sx)}px`;
            sp.style.top = `${Math.round(sy)}px`;
            sp.style.setProperty("--rot", `${Math.round(Math.random() * 360)}deg`);
            for (let j = 0; j < 7; j++) { const d = document.createElement("i"); d.style.setProperty("--a", `${j * 51 + Math.random() * 20}deg`); d.style.setProperty("--d", `${0.8 + Math.random() * 0.6}`); sp.appendChild(d); }
            document.body.appendChild(sp);
            window.setTimeout(() => sp.remove(), 2400);
          }
        }
      }
      // snowballs in the air
      balls.forEach((b, i) => {
        const ball = world.balls[i];
        if (!ball) { S(b, "opacity", "0"); return; }
        S(b, "opacity", "1");
        S(b, "transform", `translate3d(${r2(px(ball.x))}px, ${r2(py(ball.y) - ball.h * unit)}px, 0) scale(${r2(depthScale(ball.y) * Math.max(1, unit / 7))})`); // grows with the page, like the Mushies
        S(b, "zIndex", String(depthZ(ball.y) + 5));
      });
      // new snow puffs
      while (world.puffs.length) {
        const f = world.puffs.shift()!;
        const puff = make(f.moon ? "sw-puff sw-puff--moon" : "sw-puff");
        const sz = f.size * depthScale(f.y) * unit * 3.2;
        puff.style.width = puff.style.height = `${sz}px`;
        puff.style.transform = `translate3d(${px(f.x) - sz / 2}px, ${py(f.y) - f.h * unit - sz * 0.7}px, 0)`;
        puff.style.zIndex = String(depthZ(f.y) + 6);
        for (let j = 0; j < 6; j++) {
          const dot = make("sw-puff__dot", puff);
          dot.style.setProperty("--a", `${j * 60 + Math.random() * 30}deg`);
        }
        window.setTimeout(() => puff.remove(), f.moon ? 1700 : 800);
      }
      // gold twinkles (the tree's lights near a Mushie sitting in it, a star on a hook)
      while (world.glints.length) {
        const g = world.glints.shift()!;
        const e = make("sw-glint");
        e.style.transform = `translate3d(${r2(px(g.x))}px, ${r2(py(g.y))}px, 0) scale(${r2(g.size * Math.max(0.8, unit / 7))})`;
        e.style.setProperty("--d", `${r2(g.delay)}s`);
        window.setTimeout(() => e.remove(), 1000 + g.delay * 1000);
      }
      // loose snow shaken off a bough: a few clumps that fall, each a little differently, and fade
      while (world.sifts.length) {
        const f = world.sifts.shift()!;
        const e = make("sw-sift");
        e.style.transform = `translate3d(${r2(px(f.x))}px, ${r2(py(f.y))}px, 0)`;
        const dur = Math.min(1.1, Math.max(0.35, Math.sqrt(f.fall / 45)));
        for (let j = 0; j < f.n; j++) {
          const d = document.createElement("i"), rnd = Math.random;
          d.style.cssText = `--x:${r2((rnd() - 0.5) * 5 * unit)}px;--s:${r2((0.4 + rnd() * 0.5) * unit)}px;--dx:${r2((rnd() - 0.5) * 2 * unit)}px;--fall:${r2(f.fall * unit * (0.7 + rnd() * 0.3))}px;--dur:${r2(dur * (0.85 + rnd() * 0.3))}s;--d:${r2(rnd() * 0.14)}s`;
          e.appendChild(d);
        }
        window.setTimeout(() => e.remove(), 1500);
      }
      glows.forEach((g, i) => S(g, "opacity", String(r2(world.glow[i] ?? 0))));
      const st = world.star;
      if (!st) S(star, "opacity", "0");
      else {
        const k = Math.min(1, (world.t - st.t0) / 1.2);
        const ang = Math.atan2(py(st.y1) - py(st.y0), px(st.x1) - px(st.x0));
        S(star, "opacity", String(r2(k < 0.15 ? k / 0.15 : k > 0.75 ? Math.max(0, (1 - k) / 0.25) : 1)));
        S(star, "transform", `translate3d(${r2(px(st.x0 + (st.x1 - st.x0) * k))}px, ${r2(py(st.y0 + (st.y1 - st.y0) * k))}px, 0) rotate(${r2((ang * 180) / Math.PI)}deg)`);
      }
    };

    if (reduce) {
      // one calm still scene: everyone standing, sitting, waving or holding cocoa in their own spot
      for (let i = 0; i < 4; i++) world.tick(0.05);
      const calm = ["look", "sit", "wave", "cocoa", "look", "sit", "wave", "look", "cocoa"];
      world.agents.forEach((a, i) => { a.stick = -1; a.home = false; a.alpha = 1; a.pose = calm[i % calm.length]!; a.lift = 0; a.rot = 0; a.sx = 1; a.sy = 1; a.emote = null; });
      draw();
      // (drawn once, so it is drawn again when the page changes size)
      const again = new ResizeObserver(() => draw());
      again.observe(el);
      return () => { unhook(); ro.disconnect(); again.disconnect(); window.removeEventListener("christmas:baked", onBaked); el.replaceChildren(); };
    }
    // speed up for checking: localStorage "xmas-npc-speed" = 2..8
    const speed = Number(window.localStorage?.getItem("xmas-npc-speed")) || 1;
    let last = performance.now(), raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (document.hidden || el.closest(".is-still")) return;
      for (let i = 0; i < speed; i++) world.tick(dt);
      draw();
    };
    raf = requestAnimationFrame(frame);
    return () => { unhook(); cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener("christmas:baked", onBaked); el.replaceChildren(); };
  }, []);
  return <div ref={root} className="snow-world" aria-hidden />;
}
