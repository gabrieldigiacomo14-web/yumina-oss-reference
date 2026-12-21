import type { CSSProperties } from "react";

/**
 * The official Mushie in a winter pose, painted in Atelier from the official
 * picture (same design and colors) with its scarf, hat and props painted in,
 * so nothing looks stuck on (Jack, Dec 3: the drawn Santa hats looked fake).
 * No Santa hats on the banner poses either (Jack, Dec 4): hop and present were repainted without.
 */
export type MushiePose = "snowball" | "throw" | "sled" | "present" | "cocoa" | "wave" | "pull" | "hop";

export function PaintedMushie({ pose, className, flip = false, style }: { pose: MushiePose; className?: string; flip?: boolean; style?: CSSProperties }) {
  return (
    <img
      src={`/christmas/snow/${pose}.webp`}
      alt=""
      aria-hidden
      className={`painted-mushie ${flip ? "painted-mushie--flip" : ""} ${className ?? ""}`}
      decoding="async"
      draggable={false}
      style={style}
    />
  );
}
