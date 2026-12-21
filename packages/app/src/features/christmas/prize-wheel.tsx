import { SPIN_MS } from "./use-prize-spin";
import "./prize-wheel.css";

/**
 * The prize wheel: Jack's first drawing of it (Jason, Dec 19: the painted wooden one that replaced it was uglier).
 * A gold rim with small still bulbs, red and green slices with the top prize in gold, a little present on each,
 * a gold boss with a star, on a dark wooden foot.
 */
const FILLS = ["url(#xw-red)", "url(#xw-green)"];
const BULBS = ["#FFE9B0", "#F06A5A", "#FFE9B0", "#8FD3A0"];
const C = 130, R = 108;
const xy = (deg: number, r = R): [number, number] => { const a = ((deg - 90) * Math.PI) / 180; return [C + r * Math.cos(a), C + r * Math.sin(a)]; };
const point = (deg: number, r = R) => xy(deg, r).map((n) => n.toFixed(2)).join(" ");

function Present({ gold }: { gold: boolean }) {
  const ribbon = gold ? "#C8453C" : "#D9B26A";
  return (
    <g>
      <rect x="-7" y="-5" width="14" height="11" rx="1.6" fill={gold ? "#FFF3CF" : "#F4ECDD"} opacity="0.95" />
      <rect x="-8" y="-8" width="16" height="4.5" rx="1.4" fill={gold ? "#FFF8E2" : "#FFFFFF"} />
      <rect x="-1.3" y="-8" width="2.6" height="14" fill={ribbon} />
      <path d="M0 -8 C-4 -13 -8 -10 -4 -8 M0 -8 C4 -13 8 -10 4 -8" stroke={ribbon} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </g>
  );
}

export function PrizeWheel({ slices, turn = 0, spinning = false, className = "" }: { slices: number[]; turn?: number; spinning?: boolean; className?: string }) {
  const n = Math.max(1, slices.length), step = 360 / n, top = Math.max(...slices);
  return (
    <div className={`prize-wheel ${spinning ? "prize-wheel--spinning" : ""} ${className}`} aria-hidden>
      {/* the foot it turns on */}
      <svg viewBox="0 0 260 80" className="prize-wheel__stand">
        <defs>
          <linearGradient id="xw-base" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#B98A3A" /><stop offset="0.5" stopColor="#F2CF7E" /><stop offset="1" stopColor="#B98A3A" /></linearGradient>
          <linearGradient id="xw-leg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#8A5330" /><stop offset="0.45" stopColor="#7A4728" /><stop offset="0.46" stopColor="#643A20" /><stop offset="1" stopColor="#55301A" /></linearGradient>
        </defs>
        <path d="M112 0 L148 0 L176 62 L84 62 Z" fill="url(#xw-leg)" />
        <rect x="62" y="60" width="136" height="14" rx="7" fill="url(#xw-base)" />
        <rect x="70" y="62.5" width="120" height="2" rx="1" fill="#FFF1C4" opacity="0.55" />
      </svg>
      <svg viewBox="0 0 260 260" className="prize-wheel__disc" style={{ transform: `rotate(${turn}deg)`, transitionDuration: spinning ? `${SPIN_MS}ms` : "0ms" }}>
        <defs>
          <radialGradient id="xw-red" cx="130" cy="130" r="112" gradientUnits="userSpaceOnUse"><stop offset="0.25" stopColor="#7A2722" /><stop offset="1" stopColor="#B8473C" /></radialGradient>
          <radialGradient id="xw-green" cx="130" cy="130" r="112" gradientUnits="userSpaceOnUse"><stop offset="0.25" stopColor="#173322" /><stop offset="1" stopColor="#2F6A45" /></radialGradient>
          <radialGradient id="xw-gold" cx="130" cy="130" r="112" gradientUnits="userSpaceOnUse"><stop offset="0.25" stopColor="#8A6326" /><stop offset="1" stopColor="#E8B95A" /></radialGradient>
          <linearGradient id="xw-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F6D68A" /><stop offset="0.5" stopColor="#B98A3A" /><stop offset="1" stopColor="#F2CF7E" /></linearGradient>
          <radialGradient id="xw-hub" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stopColor="#FFF1C4" /><stop offset="0.55" stopColor="#E2B354" /><stop offset="1" stopColor="#9C7128" /></radialGradient>
        </defs>
        <circle cx={C} cy={C} r="127" fill="url(#xw-rim)" />
        <circle cx={C} cy={C} r="126" fill="none" stroke="#FFF1C4" strokeWidth="0.8" opacity="0.6" />
        <circle cx={C} cy={C} r="116" fill="#2A140F" />
        {Array.from({ length: n * 4 }, (_, i) => {
          const [x, y] = xy(i * (step / 4), 121.5);
          return <circle key={`b${i}`} cx={x} cy={y} r="3.4" fill={BULBS[i % BULBS.length]} stroke="#7A5420" strokeWidth="0.8" />;
        })}
        {slices.map((amount, i) => {
          const from = i * step - step / 2, gold = amount === top;
          return (
            <g key={i}>
              <path d={`M${C} ${C} L${point(from)} A${R} ${R} 0 0 1 ${point(from + step)} Z`} fill={gold ? "url(#xw-gold)" : FILLS[i % 2]} stroke="#E2BE72" strokeWidth="1.4" />
              {/* a lighter band near the rim, so each slice looks rounded */}
              <path d={`M${point(from, R - 2)} A${R - 2} ${R - 2} 0 0 1 ${point(from + step, R - 2)} L${point(from + step, R - 16)} A${R - 16} ${R - 16} 0 0 0 ${point(from, R - 16)} Z`} fill="#FFFFFF" opacity="0.07" />
              <g transform={`rotate(${i * step} ${C} ${C})`}>
                <text x={C} y="45" textAnchor="middle" className={`prize-wheel__n ${gold ? "prize-wheel__n--top" : ""}`}>{amount}</text>
                <g transform={`translate(${C} 74)`}><Present gold={gold} /></g>
              </g>
            </g>
          );
        })}
        <circle cx={C} cy={C} r="27" fill="#2A140F" stroke="#E2BE72" strokeWidth="2" />
        <circle cx={C} cy={C} r="22" fill="url(#xw-hub)" />
        <path d={`M${C} ${C - 13} l3.7 7.6 8.4 1.2-6.1 5.9 1.4 8.3-7.4-3.9-7.4 3.9 1.4-8.3-6.1-5.9 8.4-1.2z`} fill="#FFF6DA" stroke="#B98A3A" strokeWidth="1" strokeLinejoin="round" />
      </svg>
      {/* the pointer: a gold flag with a red jewel */}
      <svg viewBox="0 0 34 40" className="prize-wheel__pointer">
        <path d="M17 38 L5 9 Q5 2 17 2 Q29 2 29 9 Z" fill="#F2CF7E" stroke="#8A6326" strokeWidth="1.6" strokeLinejoin="round" />
        <circle cx="17" cy="11" r="5" fill="#C8453C" stroke="#FFE9B0" strokeWidth="1.4" />
        <circle cx="15.5" cy="9.5" r="1.4" fill="#FFFFFF" opacity="0.8" />
      </svg>
    </div>
  );
}
