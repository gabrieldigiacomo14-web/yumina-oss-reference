import { useChristmasDecor } from "@/lib/christmas-decor";
import { flakeStyle } from "./snow-math";

/** Light snow inside its parent. Off with the decorations. */
export function Snow({ className = "", count = 16 }: { className?: string; count?: number }) {
  const decor = useChristmasDecor();
  if (!decor) return null;
  return (
    <div className={`christmas-snow ${className}`} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} style={flakeStyle(i, { minSize: 3, maxSize: 6, minOp: 0.45, maxOp: 0.85, minDur: 7, maxDur: 13 })} />
      ))}
    </div>
  );
}
