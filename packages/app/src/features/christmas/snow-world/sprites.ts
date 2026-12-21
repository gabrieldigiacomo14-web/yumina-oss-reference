// Generated from the painted poses (Atelier, cut out, scaled so every cap is the same width).
/** dx: how far the picture is moved so the feet are over the spot (a fraction of its width, as drawn facing its way);
 *  dy: how far it is moved down (a fraction of its height), when the feet are not at the bottom of the picture */
export interface Sprite { w: number; h: number; face: 1 | -1; origin: string; shadow: number; dx: number; dy?: number }
/** Where the tip of the fishing rod is in "fish": right of the seat (of the picture's width), above it (of its height). */
export const ROD_TIP = { x: 0.488, y: 0.36 };
export const SPRITES: Record<string, Sprite> = {
  "carry": { w: 180, h: 233, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "cheer": { w: 192, h: 254, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "cocoa": { w: 178, h: 220, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "dance_a": { w: 237, h: 266, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "dance_b": { w: 201, h: 263, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "duck": { w: 179, h: 194, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "fallen": { w: 215, h: 153, face: 1, origin: "50% 100%", shadow: 0.95, dx: 0 },
  "getup": { w: 193, h: 232, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "hit": { w: 227, h: 230, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "hop": { w: 195, h: 235, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "knock": { w: 194, h: 259, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "laugh": { w: 192, h: 257, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "look": { w: 195, h: 255, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "pat": { w: 181, h: 250, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "present": { w: 188, h: 242, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "reach": { w: 181, h: 224, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "roll": { w: 195, h: 266, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "run_a": { w: 259, h: 262, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "run_b": { w: 242, h: 242, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "sad": { w: 183, h: 231, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "shove": { w: 201, h: 246, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "sit": { w: 187, h: 232, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "sleep": { w: 276, h: 202, face: 1, origin: "50% 100%", shadow: 0.95, dx: 0 },
  "sneak": { w: 204, h: 241, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "stretch": { w: 193, h: 237, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "throw": { w: 201, h: 242, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "trip": { w: 253, h: 247, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "tumble": { w: 232, h: 213, face: 1, origin: "50% 55%", shadow: 0.55, dx: 0 },
  "walk_a": { w: 197, h: 268, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "walk_b": { w: 214, h: 261, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "warm": { w: 184, h: 233, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  // waving: its arm up by its cap, then (_b) out to the side; the picture flips between the two (FRAMES)
  "wave": { w: 200, h: 258, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "wave_b": { w: 200, h: 258, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  "windup": { w: 224, h: 252, face: 1, origin: "50% 100%", shadow: 0.62, dx: 0 },
  // picked up by the tip of the cap: the picture hangs from there (dx and origin put the tip over the spot)
  "held_a": { w: 208, h: 311, face: 1, origin: "64.7% 0%", shadow: 0.55, dx: -0.147 },
  "held_b": { w: 207, h: 301, face: 1, origin: "36.2% 0%", shadow: 0.55, dx: 0.138 },
  "cling": { w: 193, h: 281, face: 1, origin: "50% 60%", shadow: 0.5, dx: 0 },
  // sitting on an edge, its legs hanging down over it; _b and _c are the same seat with one leg kicked up, then the
  // other (it swings its legs); "fish" sits the same way with a little rod held out to its right
  "perch": { w: 201, h: 259, face: 1, origin: "50% 84%", shadow: 0.5, dx: 0, dy: 0.16 },
  "perch_b": { w: 201, h: 259, face: 1, origin: "50% 84%", shadow: 0.5, dx: 0, dy: 0.16 },
  "perch_c": { w: 201, h: 259, face: 1, origin: "50% 84%", shadow: 0.5, dx: 0, dy: 0.16 },
  "fish": { w: 242, h: 258, face: 1, origin: "50% 84.2%", shadow: 0.5, dx: 0, dy: 0.158 },
  "float": { w: 242, h: 318, face: 1, origin: "43% 0%", shadow: 0.5, dx: 0.02 },
  "peek": { w: 193, h: 192, face: 1, origin: "50% 100%", shadow: 0.5, dx: 0 },
  // looking out from among the boughs of the tree: clean, a cap of snow and a twig on its head
  "peek_tree": { w: 197, h: 204, face: 1, origin: "50% 100%", shadow: 0.5, dx: 0 },
  // the wheel's keeper: the first drawing of it, a small Mushie with both hands on the wheel, pushing (Jack's)
  "host": { w: 170, h: 212, face: 1, origin: "46% 100%", shadow: 0.62, dx: 0.04 },
};
/** Poses without their own picture yet use a close one. */
const ALIAS: Record<string, string> = {

};
/** Poses drawn as two pictures in turn (an arm that waves): the other picture, and how long each one shows. */
const FRAMES: Record<string, { other: string; secs: number }> = { wave: { other: "wave_b", secs: 0.19 } };
/** The picture to show for a pose at this moment. */
export function frameOf(pose: string, t: number): string {
  const f = FRAMES[pose];
  return f && Math.floor(t / f.secs) % 2 ? f.other : pose;
}
export function spriteFor(pose: string): Sprite & { src: string } {
  const name = SPRITES[pose] ? pose : ALIAS[pose] && SPRITES[ALIAS[pose]!] ? ALIAS[pose]! : "walk_a";
  return { ...SPRITES[name]!, src: `/christmas/npc/${name}.webp` };
}
