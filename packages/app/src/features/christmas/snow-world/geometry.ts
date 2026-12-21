/**
 * Where things are in the painted village. There are two paintings (Jason, Dec 19: on a phone the wide one
 * left two places off the screen): the snowy night the event started with, and a tall one for phones. The page picks one with
 * setScene() BEFORE it makes a World, and everything below then speaks of that painting.
 *
 * x is % of the painting's width from the left. y is counted from the BOTTOM in units of which the painting
 * is TALL high: a Mushie at the very front is always BODY units tall, so every distance and speed in
 * world.ts means the same in both paintings. AX turns x into the same units as y.
 * In the tables below y is written in % of the painting's height, as you would measure it on the picture.
 */
export type SceneName = "wide" | "tall";
interface Pt { x: number; y: number }
export interface Roof { x0: number; y0: number; x1: number; y1: number; eave: number; slide: Pt; ground: number; lights?: number }
/** A house a Mushie can go into to sleep (one sleeper each), and be woken by a knock. */
export interface House {
  /** the threshold, where a Mushie stands as it goes through */
  door: Pt;
  /** where a visitor stands to knock */
  step: Pt;
  /** the doorway in the painting (left, right, bottom, top): it glows when someone knocks */
  box: { x0: number; x1: number; y0: number; y1: number };
}
export type PlaceName = "wishes" | "wheel" | "hearth" | "feast";
/** One of the four places you can open. */
export interface PlaceArt {
  /** what the camera walks up to (its middle), and how close */
  look: Pt; zoom: number;
  /** the tip of its name tag's pointer */
  tag: Pt;
  /** the outline you can point at */
  area: [number, number][];
  /** its cut-out, laid exactly over the painting (left, bottom, right, top) */
  cut?: [number, number, number, number];
}
interface Scene {
  /** the painting's size in pixels, and how many units high it is: fewer units = bigger Mushies and everything of theirs
   *  (Jason, Dec 19: they looked small; both paintings went from 130 / 174 to 96 / 129, about 1.35 times bigger) */
  w: number; h: number; tall: number;
  /** how fast Mushies shrink with distance (per unit) */
  shrink: number;
  field: { minX: number; maxX: number; minY: number };
  /** the back edge of the open snow: x, y */
  back: [number, number][];
  fire: Pt;
  /** the snow in front of the tree, how far to its sides they stand (x), and the tree itself: its middle, lowest branches, top, half its width there */
  tree: Pt & { side: number; mid: number; foot: number; top: number; half: number };
  houses: House[];
  moon: Pt & { r: number };
  lamp: (Pt & { ground: number }) | null;
  /** chimney rims; ground: the snow in front of that house; s: how big its smoke is */
  chimneys: (Pt & { ground: number; s: number; of: PlaceName })[];
  roofs: Roof[];
  /** the snow kept free round the prize wheel, the wheel, and its Mushie. front: the wheel stands at the very front
   *  of the snow, so all the snow in front of it is kept free too (nobody stands or walks across the wheel) */
  plaza: Pt & { rx: number; ry: number; front?: boolean };
  wheel: Pt & { h: number };
  host: Pt;
  /** Santa's sleigh: from where to where it crosses the sky */
  sleigh: { from: Pt; to: Pt };
  /** where shooting stars begin */
  stars: { x0: number; x1: number; y: number };
  /** the bunny's stretch of snow */
  bunny: { x0: number; x1: number; y0: number; y1: number };
  /** who lives here, and where each likes to be */
  homes: Record<string, [number, number]>;
  places: Record<PlaceName, PlaceArt>;
  /** the presents painted under the tree: left, bottom, right, top, in % of the painting */
  gifts: [number, number, number, number];
  /** The presents cut out of the painting, laid over it when they light up: [left, bottom, right, top]. */
  giftsCut: [number, number, number, number];
  /** Where their name stands. */
  giftsTag: Pt;
}

const WIDE: Scene = {
  w: 3840, h: 1632, tall: 96, shrink: 0.0162,
  field: { minX: 21.5, maxX: 93, minY: 1.5 },
  back: [[20, 14], [28, 16.5], [42, 16], [49, 11.8], [52, 11.2], [64, 11.2], [67, 13.5], [88, 13.5], [91, 10.5], [95, 9]],
  fire: { x: 26.2, y: 5 },
  tree: { x: 58.8, y: 11, side: 4.3, mid: 58.8, foot: 20.5, top: 57, half: 5.7 },
  houses: [{ door: { x: 85.6, y: 16.3 }, step: { x: 84.3, y: 13 }, box: { x0: 84.75, x1: 86.55, y0: 16.2, y1: 24.3 } }],
  moon: { x: 76.2, y: 82.5, r: 10.5 },
  lamp: { x: 24.42, y: 40.4, ground: 15 },
  chimneys: [{ x: 75.4, y: 41.8, ground: 12, s: 0.8, of: "hearth" }, { x: 91.5, y: 45.4, ground: 10, s: 0.8, of: "feast" }],
  roofs: [
    { x0: 69.5, y0: 39.8, x1: 78.4, y1: 38.4, eave: 27, slide: { x: 2.4, y: -12 }, ground: 12 },
    { x0: 84.4, y0: 43, x1: 93, y1: 41.6, eave: 27, slide: { x: 1, y: -14 }, ground: 10, lights: 0 },
  ],
  plaza: { x: 35.6, y: 10.4, rx: 6.6, ry: 3.8 },
  wheel: { x: 35.5, y: 9.4, h: 25 },
  // (a step nearer than the wheel: it is drawn over the wheel's light, not under it)
  host: { x: 40.9, y: 9 },
  sleigh: { from: { x: 14, y: 80 }, to: { x: 106, y: 93 } },
  stars: { x0: 34, x1: 62, y: 95 },
  bunny: { x0: 66, x1: 78, y0: 2, y1: 8 },
  homes: {
    Dozy: [24, 5], Clove: [29, 5], Pepper: [50, 5.5], Holly: [55, 10.5], Juniper: [63, 10.5], Sprout: [69, 8], Bramble: [81, 5], Jingle: [40.9, 9],
  },
  places: {
    wishes: { look: { x: 58.8, y: 38 }, zoom: 1.9, tag: { x: 58.8, y: 61.6 }, area: [[53, 20], [55, 28], [55.5, 36], [57, 47], [57.8, 60], [59.8, 60], [61, 47], [62.5, 36], [63.5, 28], [65, 20], [62.4, 13], [54, 13]], cut: [52.5, 12.5, 65.5, 61] },
    wheel: { look: { x: 37, y: 22 }, zoom: 2, tag: { x: 35.5, y: 37.6 }, area: [[30, 8], [31.5, 20], [30.4, 30], [33, 36], [38, 36], [40.6, 30], [39.5, 20], [43, 12], [42.6, 7]] },
    hearth: { look: { x: 73.6, y: 28 }, zoom: 2.6, tag: { x: 70.8, y: 42.6 }, area: [[66.6, 26], [69.5, 40.6], [74.4, 40], [74.5, 43], [76.4, 43], [76.6, 39.4], [78.6, 38.6], [80.7, 27], [80, 19.5], [68, 19.5]], cut: [66.2, 18.6, 81, 43.4] },
    feast: { look: { x: 86.4, y: 30 }, zoom: 2.3, tag: { x: 85, y: 51.8 }, area: [[80.9, 26], [79, 34], [80.8, 51], [87, 49.6], [88.6, 44], [90.2, 44], [90.6, 47], [92.8, 47], [93, 43], [95.5, 39], [93.6, 25], [92, 16.5], [83, 14.5], [81.8, 20]], cut: [78.4, 13.6, 96, 52] },
  },
  gifts: [53.7, 13.4, 63.5, 19],
  giftsCut: [52.68, 12.5, 64.48, 20.53],
  giftsTag: { x: 58.6, y: 7.4 },
};

const TALL_SCENE: Scene = {
  w: 2304, h: 4096, tall: 129, shrink: 0.0101,
  field: { minX: 5, maxX: 95, minY: 2 },
  back: [[4, 24], [16, 25.5], [22, 26], [28, 29], [32, 30.4], [48, 30.4], [56, 29.3], [66, 27], [74, 25.8], [80, 26], [86, 25.5], [96, 24.5]],
  fire: { x: 17, y: 13 },
  tree: { x: 39.3, y: 30, side: 10, mid: 39.3, foot: 35, top: 52.6, half: 11 },
  houses: [{ door: { x: 81.4, y: 28.4 }, step: { x: 79, y: 25.4 }, box: { x0: 79, x1: 83.6, y0: 28.3, y1: 33.6 } }],
  moon: { x: 75.8, y: 86.5, r: 6.5 },
  lamp: { x: 19.4, y: 44.4, ground: 25.6 },
  chimneys: [{ x: 94.6, y: 45.3, ground: 24.6, s: 0.7, of: "feast" }],
  roofs: [{ x0: 81, y0: 43.8, x1: 94, y1: 43.4, eave: 34, slide: { x: 1, y: -9 }, ground: 24.6, lights: 0 }],
  // (the wheel stands at the very front, so that its name above it stays clear of the presents under the tree)
  plaza: { x: 44, y: 5.4, rx: 21, ry: 3, front: true },
  wheel: { x: 44, y: 4.4, h: 16 },
  host: { x: 62.5, y: 4.1 },
  sleigh: { from: { x: -8, y: 70 }, to: { x: 108, y: 78 } },
  stars: { x0: 6, x1: 40, y: 78 },
  bunny: { x0: 72, x1: 90, y0: 11, y1: 19 },
  homes: { Dozy: [8, 13], Clove: [22, 12.6], Bramble: [18, 4], Pepper: [78, 5], Sprout: [84, 17], Holly: [30.5, 28.5], Juniper: [56, 26], Jingle: [62.5, 4.1] },
  places: {
    wishes: { look: { x: 39.3, y: 42 }, zoom: 1.8, tag: { x: 39.3, y: 55.4 }, area: [[28, 35], [33, 42], [36, 50], [38.4, 54], [40.2, 54], [42.5, 50], [46, 42], [51, 35], [48.5, 31.5], [29, 31.5]], cut: [26, 30.6, 53, 54.4] },
    wheel: { look: { x: 47, y: 13 }, zoom: 1.6, tag: { x: 44, y: 21.8 }, area: [[29, 3.6], [32, 11.6], [30.6, 16.6], [37, 21.6], [51, 21.6], [57.4, 16.6], [56.5, 11.6], [69, 10.6], [69, 2.6], [30, 2.2]] },
    hearth: { look: { x: 64, y: 47 }, zoom: 2.4, tag: { x: 65.5, y: 51.2 }, area: [[55, 45.5], [55.6, 48.6], [60, 51], [71, 51], [73, 47.6], [73, 44.6], [57, 43.6]], cut: [54.6, 43.6, 73.6, 51.4] },
    feast: { look: { x: 84, y: 36 }, zoom: 2, tag: { x: 84, y: 45 }, area: [[69, 34], [80, 44.6], [92, 44], [93, 46], [98.6, 46], [100, 43], [100, 27.5], [84, 26.5], [73, 28.5]], cut: [69, 26.4, 100, 46.4] },
  },
  gifts: [29.6, 31.8, 48.3, 34.5],
  giftsCut: [28.47, 31, 49.48, 36],
  giftsTag: { x: 59, y: 31.3 },
};

const SCENES: Record<SceneName, Scene> = { wide: WIDE, tall: TALL_SCENE };

/** Further back = smaller. A Mushie standing at y = 0 is BODY units tall. */
export const BODY = 12.5;

// ── the painting in use (live bindings: everyone who imports these sees the current one) ──
export let scene: SceneName = "wide";
let S: Scene = WIDE;
const up = <T extends Pt>(p: T): T => ({ ...p, y: (p.y * S.tall) / 100 });
/** % of the painting's height, in units */
export const tall = (pct: number) => (pct * S.tall) / 100;

/** How many units high the painting is, and units per 1% of its width. */
export let TALL = 0;
export let AX = 1;
/** The open snow the Mushies walk on. */
export let FIELD = WIDE.field;
/** The campfire; two sit either side in front of it and two behind. */
export let FIRE: Pt = WIDE.fire;
export let FIRE_SEATS: (Pt & { face: 1 | -1 })[] = [];
/** The snow in front of the tree (for dancing, ornaments and presents), and how far to its sides they stand. */
export let TREE: Pt & { side: number } = WIDE.tree;
/** The tree itself: its lowest branches, its top, and half its width at the lowest branches. */
export let TREE_ART = { x: 0, foot: 0, top: 0, half: 0 };
export let HOUSES: House[] = [];
/** The painted moon: its middle and its radius. */
export let MOON: Pt & { r: number } = WIDE.moon;
/** The top of the street lamp, and the snow at its foot (a painting may have none). */
export let LAMP_TOP: (Pt & { ground: number }) | null = null;
export let CHIMNEYS: Scene["chimneys"] = [];
/** The snowy roofs: the ridge from (x0, y0) to (x1, y1), how far down the eave is, and which way the snow slopes towards you. */
export let ROOFS: Roof[] = [];
/** The snow round the prize wheel: only its own Mushie stands there, everyone else walks round it. */
export let PLAZA: Scene["plaza"] = WIDE.plaza;
export let WHEEL: Pt & { h: number } = WIDE.wheel;
export let WHEEL_HOST: Pt = WIDE.host;
export let SLEIGH: Scene["sleigh"] = WIDE.sleigh;
export let STARS: Scene["stars"] = WIDE.stars;
export let BUNNY: Scene["bunny"] = WIDE.bunny;
export let HOMES: Record<string, Pt> = {};
export let PLACES: Scene["places"] = WIDE.places;
/** The presents painted under the tree: left, bottom, right, top, in % of the painting. */
export let TREE_GIFTS: Scene["gifts"] = WIDE.gifts;
export let GIFTS_CUT: Scene["giftsCut"] = WIDE.giftsCut;
export let GIFTS_TAG: Pt = WIDE.giftsTag;
let BACK: [number, number][] = [];

export function setScene(name: SceneName) {
  scene = name;
  S = SCENES[name];
  const T = S.tall;
  TALL = T;
  AX = (S.w / S.h) * (T / 100);
  FIELD = { ...S.field, minY: tall(S.field.minY) };
  BACK = S.back.map(([x, y]) => [x, tall(y)]);
  FIRE = up(S.fire);
  FIRE_SEATS = [
    { x: FIRE.x - 7.5 / AX, y: FIRE.y - 0.4, face: 1 },
    { x: FIRE.x + 7.5 / AX, y: FIRE.y - 0.4, face: -1 },
    // behind, far enough apart (and back) that nobody is drawn over anybody
    { x: FIRE.x - 3.8 / AX, y: FIRE.y + 4.2, face: 1 },
    { x: FIRE.x + 3.8 / AX, y: FIRE.y + 4.2, face: -1 },
  ];
  TREE = { x: S.tree.x, y: tall(S.tree.y), side: S.tree.side };
  TREE_ART = { x: S.tree.mid, foot: tall(S.tree.foot), top: tall(S.tree.top), half: S.tree.half };
  HOUSES = S.houses.map((h) => ({ door: up(h.door), step: up(h.step), box: { ...h.box, y0: tall(h.box.y0), y1: tall(h.box.y1) } }));
  MOON = { ...up(S.moon), r: tall(S.moon.r) };
  LAMP_TOP = S.lamp && { ...up(S.lamp), ground: tall(S.lamp.ground) };
  CHIMNEYS = S.chimneys.map((c) => ({ ...up(c), ground: tall(c.ground) }));
  ROOFS = S.roofs.map((r) => ({ ...r, y0: tall(r.y0), y1: tall(r.y1), eave: tall(r.eave), ground: tall(r.ground), slide: up(r.slide) }));
  PLAZA = { ...up(S.plaza), ry: tall(S.plaza.ry) };
  WHEEL = { ...up(S.wheel), h: tall(S.wheel.h) };
  WHEEL_HOST = up(S.host);
  SLEIGH = { from: up(S.sleigh.from), to: up(S.sleigh.to) };
  STARS = { ...S.stars, y: tall(S.stars.y) };
  BUNNY = { ...S.bunny, y0: tall(S.bunny.y0), y1: tall(S.bunny.y1) };
  HOMES = Object.fromEntries(Object.entries(S.homes).map(([n, [x, y]]) => [n, { x, y: tall(y) }]));
  PLACES = S.places;
  TREE_GIFTS = S.gifts;
  GIFTS_CUT = S.giftsCut;
  GIFTS_TAG = S.giftsTag;
}
setScene("wide");

/** The painting's shape (width over height) and its picture, for the page. */
export const sceneSize = (name: SceneName) => ({ w: SCENES[name].w, h: SCENES[name].h });

/** How far back a Mushie may go at each x. */
export function maxY(x: number): number {
  const first = BACK[0]!, last = BACK[BACK.length - 1]!;
  if (x <= first[0]) return first[1];
  for (let i = 1; i < BACK.length; i++) {
    const [x1, y1] = BACK[i]!;
    if (x <= x1) { const [x0, y0] = BACK[i - 1]!; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); }
  }
  return last[1];
}
export function depthScale(y: number): number { return Math.max(0.3, 1 - y * S.shrink); }
/** How far back something drawn at this scale is (a Mushie up on the moon is far away, and small). */
export const depthFor = (scale: number) => (1 - scale) / S.shrink;
/** What stands nearer is drawn in front. */
export const depthZ = (y: number) => Math.round(2000 - y * 15);

/** The ridge's height at x, or null beside the roof. */
export function roofTop(r: Roof, x: number): number | null {
  return x < r.x0 || x > r.x1 ? null : r.y0 + ((x - r.x0) / (r.x1 - r.x0)) * (r.y1 - r.y0);
}
/** Half the tree's width (x) at a height. */
export const treeHalf = (y: number) => TREE_ART.half * Math.max(0, Math.min(1, (TREE_ART.top - y) / (TREE_ART.top - TREE_ART.foot)));
/** Inside the Christmas tree: a cone from its lowest branches up to the star. */
export function inTree(x: number, y: number): boolean {
  return y > TREE_ART.foot - 2 && y < TREE_ART.top + 4 && Math.abs(x - TREE_ART.x) < treeHalf(y) + 0.7;
}
/** In front of a plaza that reaches the front of the snow: there the only way off it is sideways, and the only way round is behind. */
export const beforePlaza = (y: number) => !!PLAZA.front && y < PLAZA.y;
/** How far into the plaza a spot is: below 1 is on it. */
export const onPlaza = (x: number, y: number) => Math.hypot((x - PLAZA.x) / PLAZA.rx, beforePlaza(y) ? 0 : (y - PLAZA.y) / PLAZA.ry);
/** The place whose outline holds this point (painting %, both ways), or null. */
export function placeAt(x: number, yPct: number): PlaceName | null {
  for (const name of ["wheel", "hearth", "feast", "wishes"] as const) {
    const p = PLACES[name].area;
    let inside = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [xi, yi] = p[i]!, [xj, yj] = p[j]!;
      if (yi > yPct !== yj > yPct && x < ((xj - xi) * (yPct - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) return name;
  }
  return null;
}

export function clampToField(x: number, y: number): Pt {
  const cx = Math.min(FIELD.maxX, Math.max(FIELD.minX, x));
  const cy = Math.min(maxY(cx), Math.max(FIELD.minY, y));
  return { x: cx, y: cy };
}
/** The nearest spot beside the plaza (where it is already, if it is not on it). */
export function offPlaza(x: number, y: number, room = 1.12): Pt {
  const d = onPlaza(x, y);
  if (d >= room) return { x, y };
  if (beforePlaza(y)) return clampToField(PLAZA.x + (x < PLAZA.x ? -1 : 1) * PLAZA.rx * room, y);
  const ux = d > 0.01 ? (x - PLAZA.x) / PLAZA.rx / d : 1, uy = d > 0.01 ? (y - PLAZA.y) / PLAZA.ry / d : 0;
  return clampToField(PLAZA.x + ux * PLAZA.rx * room, PLAZA.y + uy * PLAZA.ry * room);
}

/** Distance on screen between two ground points, in units. */
export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot((ax - bx) * AX, ay - by);
}
/** Distance from a point to a segment, in units. */
export function distToSegment(px: number, py: number, a: Pt, b: Pt): number {
  const ax = a.x * AX, bx = b.x * AX, qx = px * AX;
  const dx = bx - ax, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((qx - ax) * dx + (py - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(qx - (ax + t * dx), py - (a.y + t * dy));
}
