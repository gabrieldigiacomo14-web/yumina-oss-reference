import type { World } from "./world";

/**
 * The link between the Mushies' village (drawn behind the page, where it cannot be clicked) and the page on top.
 * The village fills these in while it is on screen; the page asks them when you hover or click an empty part of
 * the page, and shows a Mushie's card (mushie-card.tsx).
 */
export const village: {
  world: World | null;
  /** the Mushie drawn at this point on screen (the one in front), or -1 */
  hit: ((x: number, y: number) => number) | null;
  /** the thing at this point on screen you can click (fire, snowman, tree, feast, hearth, wheel, lamp, moon, ...), or null */
  thing: ((x: number, y: number) => string | null) | null;
  /** the spot on the open snow at this point on screen (x in %, y in units: geometry.ts), or null */
  snowAt: ((x: number, y: number) => { x: number; y: number } | null) | null;
  /** this point on screen in the painting (x in %, y in units from the bottom), wherever it is */
  at: ((x: number, y: number) => { x: number; y: number } | null) | null;
  /** where a Mushie's picture is on screen right now */
  rectOf: ((id: number) => DOMRect | null) | null;
  /** the village is a still picture (less motion asked for): its Mushies can be met but not sent anywhere */
  still: boolean;
  /** shows a name tag over this Mushie (the one under the pointer, or whose card is open); -1 for none */
  tag: number;
} = { world: null, hit: null, thing: null, snowAt: null, at: null, rectOf: null, still: false, tag: -1 };
