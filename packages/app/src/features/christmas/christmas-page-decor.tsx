import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";
import { useChristmasDecor } from "@/lib/christmas-decor";
import { PresentGlyph, SnowflakeGlyph, SnowmanGlyph, StarGlyph, TreeGlyph } from "./christmas-art";
import { flakeStyle } from "./snow-math";
import "./christmas.css";

/** What hangs from the garland, left to right: short drops, so they stay above the page's titles and tabs. */
const ORNAMENTS: { at: number; drop: number; node: ReactNode }[] = [
  { at: 6, drop: 10, node: <StarGlyph /> },
  { at: 17, drop: 16, node: <SnowflakeGlyph /> },
  { at: 28, drop: 12, node: <TreeGlyph /> },
  { at: 39, drop: 18, node: <PresentGlyph /> },
  { at: 50, drop: 11, node: <SnowmanGlyph /> },
  { at: 61, drop: 17, node: <SnowflakeGlyph /> },
  { at: 72, drop: 12, node: <StarGlyph /> },
  { at: 83, drop: 16, node: <PresentGlyph box="#2F5A3F" lid="#3A6E4D" /> },
  { at: 94, drop: 10, node: <TreeGlyph /> },
];
const BULB_COLORS = ["#D9B26A", "#C8453C", "#3A6E4D", "#D9B26A", "#4A6C9C"];
const SWAGS = 16;
/** The village (the event page) is a snow scene: its snow is thick, with six-armed flakes among the round ones. */
const FLAKES = 54;
/** Everywhere else the snow is something at the edge of your eye: fewer, small, soft dots, never a shape over a word. */
const DOTS = 30;
const QUIET = ["/app/community/thread/", "/app/community/new", "/app/messages", "/app/generate", "/app/updates", "/app/learn", "/app/shop", "/app/plans"];

/**
 * How much of the dress-up a page gets.
 * none: where people work or play (admin, the editors, a room, a playthrough): nothing, like a card's own play screen.
 *   The Jam's page too: it is a painted night with its own string of lights, and ours ran straight through it.
 * quiet: where people read, write, make things or pay (a thread, a new post, messages, the workbench, the update log, the lessons,
 *   the shop): the lights, no snow.
 */
function dressFor(pathname: string): "none" | "quiet" | "village" | "full" {
  const p = pathname;
  if (p === "/app/admin" || p.startsWith("/app/admin/")) return "none";
  if (p.startsWith("/app/studio") || p === "/app/worlds/create" || /^\/app\/(worlds|bundles)\/[^/]+\/edit/.test(p)) return "none";
  if (p.startsWith("/app/room/") || p.startsWith("/app/playthrough/") || p.startsWith("/app/join/") || p.startsWith("/app/jam")) return "none";
  if (QUIET.some((q) => p.startsWith(q))) return "quiet";
  return p.startsWith("/app/christmas") ? "village" : "full";
}

/**
 * Christmas week: slow snow over the page and a garland of still lights under
 * the top bar (dressFor says which pages get which; a card's own play screen
 * gets none, the shell leaves this out there). Pointer-events none, transforms
 * and opacity only, nothing blinks. Off with the Christmas switch in Settings.
 */
export function ChristmasPageDecor() {
  const on = useChristmasDecor();
  // The hanging ornaments only on the Christmas page, which leaves room under the garland;
  // elsewhere a page's title sits right under it, so there it's just the lights.
  const { pathname } = useLocation();
  const dress = dressFor(pathname);
  const ornaments = dress === "village";
  // scrolled down the Christmas page, the hanging ornaments fade out (they hung over day labels and buttons)
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (!ornaments) return;
    const onScroll = (e: Event) => { const el = e.target as HTMLElement; if (el && typeof el.scrollTop === "number") setScrolled(el.scrollTop > 24); };
    window.addEventListener("scroll", onScroll, true);
    return () => window.removeEventListener("scroll", onScroll, true);
  }, [ornaments]);
  if (!on || dress === "none") return null;
  return (
    <div className="christmas-page-decor" aria-hidden>
      {dress === "village" ? (
        <div className="christmas-page-snow">
          {Array.from({ length: FLAKES }, (_, i) => (i % 3 === 0
            // Every third one is a real six-armed flake, the rest are soft round snow.
            ? <span key={i} className="christmas-flake" style={flakeStyle(i, { minSize: 11, maxSize: 20, minOp: 0.45, maxOp: 0.8, minDur: 14, maxDur: 24, drift: 40 })} />
            : <span key={i} className="christmas-dot" style={flakeStyle(i, { minSize: 4, maxSize: 9, minOp: 0.4, maxOp: 0.85, minDur: 10, maxDur: 20 })} />))}
        </div>
      ) : dress === "full" ? (
        <div className="christmas-page-snow">
          {Array.from({ length: DOTS }, (_, i) => (
            <span key={i} className="christmas-dot" style={flakeStyle(i, { minSize: 3, maxSize: 6, minOp: 0.28, maxOp: 0.6, minDur: 13, maxDur: 24, drift: 26 })} />
          ))}
        </div>
      ) : null}
      <div className={`christmas-garland ${scrolled ? "christmas-garland--scrolled" : ""}`}>
        <svg viewBox="0 0 1000 24" preserveAspectRatio="none" className="christmas-garland__wire">
          <path d={Array.from({ length: SWAGS }, (_, i) => {
            const w = 1000 / SWAGS;
            return `${i === 0 ? "M0 2 " : ""}Q${i * w + w / 2} 22 ${(i + 1) * w} 2`;
          }).join(" ")} stroke="rgba(217,178,106,0.5)" strokeWidth="1.4" fill="none" vectorEffect="non-scaling-stroke" />
        </svg>
        {Array.from({ length: SWAGS }, (_, i) => (
          <span key={i} className={`christmas-garland__bulb ${i % 2 ? "christmas-garland__bulb--odd" : ""}`}
            style={{ left: `${((i + 0.5) / SWAGS) * 100}%`, background: BULB_COLORS[i % BULB_COLORS.length] }} />
        ))}
        {ornaments && ORNAMENTS.map((o, i) => (
          <span key={i} className={`christmas-garland__ornament ${i % 2 ? "christmas-garland__ornament--odd" : ""}`}
            style={{ left: `${o.at}%`, ["--drop" as string]: `${o.drop}px`, ["--dur" as string]: `${4.5 + (i % 3) * 0.8}s`, ["--delay" as string]: `${-i * 0.7}s` }}>
            <span className="christmas-garland__thread" />
            <span className="christmas-garland__charm">{o.node}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
