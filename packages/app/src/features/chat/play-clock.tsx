import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { useUiStore } from "@/stores/ui";

/** Milliseconds from `now` to the start of the next minute, so the clock turns over with the system's. */
export function msToNextMinute(now: number): number {
  return 60_000 - (now % 60_000);
}

export type SkyPhase = "day" | "dusk" | "night";

/** What the sky looks like at this hour: the glyph beside the time follows it. */
export function skyPhase(hour: number): SkyPhase {
  if (hour >= 7 && hour < 17) return "day";
  if ((hour >= 17 && hour < 20) || (hour >= 5 && hour < 7)) return "dusk";
  return "night";
}

/** After midnight and before five: the moon glows a little warmer. Never a popup. */
export function isSmallHours(hour: number): boolean {
  return hour >= 0 && hour < 5;
}

/** A pause this long (tab away, clock off) starts the reading time over. */
export const READING_BREAK_MS = 30 * 60_000;

/**
 * How long the player has been reading, once it has been an hour: under that it says nothing (the point is to
 * notice hours going by, olit44: "read for hours to realise its 2 am already"). Minutes in steps of five.
 */
export function readingSpan(ms: number): { h: number; m: number } | null {
  if (ms < 60 * 60_000) return null;
  const minutes = Math.floor(ms / 60_000);
  return { h: Math.floor(minutes / 60), m: Math.floor((minutes % 60) / 5) * 5 };
}

// One reading stretch per page: it starts when the clock first shows and starts over after a break
// (READING_BREAK_MS without any clock on screen, or the tab away that long).
let readingSince: number | null = null;
let lastSeen = 0;
export function noteClockSeen(now: number): number {
  if (readingSince === null || now - lastSeen > READING_BREAK_MS) readingSince = now;
  lastSeen = now;
  return readingSince;
}
/** For tests. */
export function resetReadingClock(): void {
  readingSince = null;
  lastSeen = 0;
}

type ClockState = { time: string; hour: number; span: { h: number; m: number } | null };

/**
 * The local time in the reader's language, the hour, and how long they have been reading; null while the player
 * has the clock off ("+" menu → Reading, or Settings → Display). It changes on the minute.
 */
export function usePlayClock(): ClockState | null {
  const on = useUiStore((s) => s.showClock === true);
  const { i18n } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  const [since, setSince] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const at = Date.now();
      setSince(noteClockSeen(at));
      setNow(at);
      timer = setTimeout(tick, msToNextMinute(Date.now()));
    };
    tick();
    // a tab in the background has its timers held back: catch up when it is looked at again
    const onVisible = () => { if (document.visibilityState === "visible") { clearTimeout(timer); tick(); } };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [on]);
  if (!on) return null;
  return {
    time: new Intl.DateTimeFormat(i18n.language, { hour: "numeric", minute: "2-digit" }).format(now),
    hour: new Date(now).getHours(),
    span: readingSpan(now - since),
  };
}

/** True a few seconds after the last pointer, key or scroll: the clock steps back while the story is read. */
function useIdle(afterMs = 4000): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let timer = setTimeout(() => setIdle(true), afterMs);
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), afterMs);
    };
    const events = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"] as const;
    for (const e of events) window.addEventListener(e, wake, { passive: true });
    return () => { clearTimeout(timer); for (const e of events) window.removeEventListener(e, wake); };
  }, [afterMs]);
  return idle;
}

/** The sky at this hour in Yumina gold: a sun, a sun on the horizon, or a crescent with its star. */
export function SkyGlyph({ phase, className = "" }: { phase: SkyPhase; className?: string }) {
  const mask = useId();
  if (phase === "night") {
    return (
      <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
        <mask id={mask}>
          <rect width="16" height="16" fill="white" />
          <circle cx="10.4" cy="6.1" r="4.7" fill="black" />
        </mask>
        <circle cx="7.4" cy="8.6" r="5.4" fill="currentColor" mask={`url(#${mask})`} />
        <path d="M12.6 1.4l.45 1.15 1.15.45-1.15.45-.45 1.15-.45-1.15-1.15-.45 1.15-.45z" fill="currentColor" opacity="0.9" />
      </svg>
    );
  }
  if (phase === "dusk") {
    return (
      <svg viewBox="0 0 16 16" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
        <path d="M4.6 11a3.4 3.4 0 0 1 6.8 0" fill="currentColor" fillOpacity="0.25" />
        <path d="M1.8 11h12.4M8 4.2v1.4M3.3 6.3l1 1M12.7 6.3l-1 1" />
        <path d="M5 13.5h6" opacity="0.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
      <circle cx="8" cy="8" r="2.9" fill="currentColor" fillOpacity="0.3" />
      <path d="M8 1.6v1.5M8 12.9v1.5M1.6 8h1.5M12.9 8h1.5M3.5 3.5l1 1M11.5 11.5l1 1M3.5 12.5l1-1M11.5 4.5l1-1" />
    </svg>
  );
}

function useSpanText(span: ClockState["span"]): string | null {
  const { t } = useTranslation("chat");
  if (!span) return null;
  const duration = span.m === 0 ? t("clock.hours", { count: span.h }) : t("clock.hoursMinutes", { h: span.h, m: span.m });
  return t("clock.reading", { duration });
}

/** The time beside the play header's own controls: the sky glyph, the time, and (after an hour) how long. */
export function PlayClock({ className = "", spanOnPhone = false }: { className?: string; spanOnPhone?: boolean }) {
  const clock = usePlayClock();
  const spanText = useSpanText(clock?.span ?? null);
  if (!clock) return null;
  const phase = skyPhase(clock.hour);
  const late = isSmallHours(clock.hour);
  return (
    <span data-play-clock="" className={`inline-flex shrink-0 items-center gap-1.5 text-xs ${className}`}>
      <SkyGlyph
        phase={phase}
        className={`h-3.5 w-3.5 ${late ? "text-gold drop-shadow-[0_0_4px_rgba(201,162,94,0.75)]" : "text-gold/70"}`}
      />
      <span className="font-semibold tabular-nums tracking-[0.03em] text-foreground/70">{clock.time}</span>
      {spanText && <span className={`${spanOnPhone ? "inline" : "hidden sm:inline"} whitespace-nowrap text-gold/70`}>· {spanText}</span>}
    </span>
  );
}

/**
 * The empty margin left of a plain chat's text in a play area this wide, as globals.css lays the transcript out
 * (--play-surface-max and --play-page-gutter at each width; keep the two in step). Narrower than 1180 px the text
 * runs nearly edge to edge.
 */
export function plainChatMargin(playWidth: number): number {
  if (playWidth < 1180) return 0;
  if (playWidth < 1440) return (playWidth - 64 * 15.25) / 2 + 16;
  if (playWidth < 1680) return (playWidth - 80 * 16) / 2 + 22;
  return (playWidth - 94 * 14.25) / 2 + 22;
}

/** What the corner seal takes from the left edge, with room for a 12-hour time ("12:23 AM"). */
export const CORNER_CLOCK_SPACE = 120;

export type ClockPlacement = "bar" | "corner" | "strip";

/**
 * Where the time goes over fullscreen play. A card that draws its own screen keeps all of it: the time rides in the
 * play bar that comes down on a tap or hover. A plain chat keeps the corner seal where the margin beside the text is
 * wide enough, and otherwise gets a thin band of its own above the story, so no line ever sits under the time.
 */
export function clockPlacement(ownScreen: boolean, playWidth: number): ClockPlacement {
  if (ownScreen) return "bar";
  return plainChatMargin(playWidth) >= CORNER_CLOCK_SPACE ? "corner" : "strip";
}

/** The play area's width, kept current: the corner seal only fits beside the text on a wide one. */
export function useElementWidth(el: HTMLElement | null): number {
  const [width, setWidth] = useState(() => (typeof window === "undefined" ? 0 : window.innerWidth));
  useEffect(() => {
    if (!el) return;
    setWidth(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width;
      if (typeof next === "number") setWidth(next);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);
  return width;
}

/**
 * The time over a plain chat on a wide screen: a small dark seal with a gold hairline in the empty margin at the
 * top-left of the play area (so a sidebar never covers it), clear of the play controls (top centre) and the exit
 * button (top right). Only the time: how long the player has been at it shows in the play bar. It steps back a few
 * seconds after the last touch. Taps go through it.
 */
export function PlayClockTab() {
  const clock = usePlayClock();
  const idle = useIdle();
  if (!clock) return null;
  const phase = skyPhase(clock.hour);
  const late = isSmallHours(clock.hour);
  const position = {
    top: "max(0.625rem, env(safe-area-inset-top, 0px))",
    left: "max(0.625rem, env(safe-area-inset-left, 0px))",
  };
  return (
    <div
      data-play-clock=""
      aria-hidden="true"
      className={`pointer-events-none absolute z-40 select-none rounded-full p-px shadow-[0_4px_18px_rgba(0,0,0,0.4)] transition-opacity duration-700 ${idle ? "opacity-75" : "opacity-100"}`}
      style={{
        ...position,
        background: late
          ? "linear-gradient(100deg, rgba(201,162,94,0.85), rgba(201,162,94,0.35) 45%, rgba(201,162,94,0.12))"
          : "linear-gradient(100deg, rgba(201,162,94,0.6), rgba(201,162,94,0.2) 45%, rgba(201,162,94,0.06))",
      }}
    >
      <div className="flex items-center gap-2 rounded-full bg-[#121316]/85 py-[3px] pl-[3px] pr-3 backdrop-blur-md">
        <span
          className={`grid h-6 w-6 place-items-center rounded-full ring-1 ${late ? "ring-gold/70" : "ring-gold/45"}`}
          style={{
            background: late
              ? "radial-gradient(circle at 40% 35%, rgba(201,162,94,0.5), rgba(201,162,94,0.12) 55%, rgba(18,19,22,0.92))"
              : "radial-gradient(circle at 40% 35%, rgba(201,162,94,0.3), rgba(18,19,22,0.88) 72%)",
            boxShadow: late ? "0 0 12px rgba(201,162,94,0.45)" : undefined,
          }}
        >
          <SkyGlyph
            phase={phase}
            className={`h-[15px] w-[15px] ${late ? "text-[#E9CB8C] drop-shadow-[0_0_4px_rgba(233,203,140,0.9)]" : "text-gold"}`}
          />
        </span>
        <span className="text-[13px] font-semibold leading-none tabular-nums tracking-[0.06em] text-[#E8E2D2]">{clock.time}</span>
      </div>
    </div>
  );
}

/**
 * The time inside the touch play tab (theater mode on a card that draws its own screen): shown only while the tab is
 * open, in the tab's own dark style. Only the time. Taps go through it.
 */
export function PlayClockPill() {
  const clock = usePlayClock();
  if (!clock) return null;
  const late = isSmallHours(clock.hour);
  return (
    <span
      data-play-clock=""
      aria-hidden="true"
      className="pointer-events-none flex h-11 shrink-0 select-none items-center gap-1.5 rounded-lg bg-black/70 px-3 shadow-lg backdrop-blur-sm"
    >
      <SkyGlyph
        phase={skyPhase(clock.hour)}
        className={`h-3.5 w-3.5 ${late ? "text-[#E9CB8C] drop-shadow-[0_0_4px_rgba(233,203,140,0.9)]" : "text-gold"}`}
      />
      <span className="text-[13px] font-semibold leading-none tabular-nums tracking-[0.04em] text-white/85">{clock.time}</span>
    </span>
  );
}

/**
 * The time above a plain chat where there is no margin beside the text (a phone, a narrow window): a thin band of its
 * own at the top of the play area, so the story starts below it instead of under it. The phone's notch is already
 * kept clear by the play page itself (globals.css, .app-shell-main on the play page), so the band adds no inset.
 */
export function PlayClockStrip() {
  const on = useUiStore((s) => s.showClock === true);
  if (!on) return null;
  return (
    <div
      data-play-clock-strip=""
      aria-hidden="true"
      className="flex shrink-0 select-none items-end bg-background pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-3"
      style={{ height: "1.75rem", paddingBottom: "0.25rem" }}
    >
      <PlayClock spanOnPhone />
    </div>
  );
}
