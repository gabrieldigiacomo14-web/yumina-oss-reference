import type React from "react";
/** Christmas 2026 drawings. The mascot is the official image, unchanged; these sit around it. */

/** A small wrapped present with a gold ribbon. */
export function PresentGlyph({ className, box = "#9E3B35", lid = "#B8463E" }: { className?: string; box?: string; lid?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden xmlns="http://www.w3.org/2000/svg">
      <path d="M16 9.5c-1.6-3.6-5.6-4.6-6.6-2.6-.9 1.9 2.4 3 6.6 2.6zM16 9.5c1.6-3.6 5.6-4.6 6.6-2.6.9 1.9-2.4 3-6.6 2.6z" fill="none" stroke="#D9B26A" strokeWidth="1.6" strokeLinejoin="round" />
      <rect x="6" y="14" width="20" height="13" rx="2" fill={box} />
      <rect x="5" y="9.5" width="22" height="5.5" rx="1.6" fill={lid} />
      <rect x="14.4" y="9.5" width="3.2" height="17.5" fill="#D9B26A" />
      <rect x="6" y="15" width="20" height="1.2" fill="#000" opacity="0.18" />
    </svg>
  );
}

/** A small Christmas tree with a gold star and a few still lights. */
export function TreeGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 80" className={className} aria-hidden xmlns="http://www.w3.org/2000/svg">
      <rect x="26" y="64" width="8" height="10" rx="1.5" fill="#6B4A2E" />
      <path d="M30 14 L48 40 H38 L52 60 H8 L22 40 H12 Z" fill="#2F5A3F" />
      <path d="M30 14 L48 40 H38 L52 60 H30 Z" fill="#284D36" />
      <path d="M30 4 l2.6 5.4 5.9.8-4.3 4.1 1 5.8L30 17.3l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" fill="#D9B26A" />
      <circle cx="24" cy="36" r="2.2" fill="#C8453C" /><circle cx="35" cy="44" r="2.2" fill="#D9B26A" />
      <circle cx="20" cy="54" r="2.2" fill="#D9B26A" /><circle cx="40" cy="55" r="2.2" fill="#C8453C" />
      <circle cx="30" cy="27" r="2" fill="#F7F3EA" />
    </svg>
  );
}

/** A small snowman with a red scarf. */
export function SnowmanGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 80" className={className} aria-hidden xmlns="http://www.w3.org/2000/svg">
      <circle cx="30" cy="56" r="18" fill="#EFEBE3" />
      <circle cx="30" cy="28" r="12" fill="#F7F3EA" />
      <rect x="20" y="12" width="20" height="4" rx="1" fill="#2A2A30" />
      <rect x="23" y="2" width="14" height="12" rx="1.5" fill="#2A2A30" />
      <circle cx="26" cy="26" r="1.4" fill="#2A2A30" /><circle cx="34" cy="26" r="1.4" fill="#2A2A30" />
      <path d="M30 29 L37 31 L30 32 Z" fill="#E08A3A" />
      <path d="M19 38 C25 42 35 42 41 38 L41 42 C35 46 25 46 19 42 Z" fill="#C8453C" />
      <path d="M36 42 L39 52 L35 52 L33 43 Z" fill="#A8352E" />
      <circle cx="30" cy="52" r="1.6" fill="#2A2A30" /><circle cx="30" cy="60" r="1.6" fill="#2A2A30" />
    </svg>
  );
}

/** A six-armed snowflake. */
export function SnowflakeGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden xmlns="http://www.w3.org/2000/svg">
      <g stroke="#E8EEF5" strokeWidth="2.4" strokeLinecap="round" fill="none">
        {[0, 60, 120].map((r) => (
          <g key={r} transform={`rotate(${r} 20 20)`}>
            <path d="M20 3 V37" />
            <path d="M15 7 L20 11 L25 7 M15 33 L20 29 L25 33" />
          </g>
        ))}
      </g>
    </svg>
  );
}

/** A gold five-point star. */
export function StarGlyph({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 40 40" className={className} style={style} aria-hidden xmlns="http://www.w3.org/2000/svg">
      <path d="M20 3 l5.1 10.6 11.6 1.6-8.5 8.1 2.1 11.5L20 29.3l-10.3 5.5 2.1-11.5-8.5-8.1 11.6-1.6z" fill="#D9B26A" stroke="#B08A45" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

