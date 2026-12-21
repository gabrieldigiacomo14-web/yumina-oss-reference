import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuthGuard } from "@/hooks/use-auth-guard";
import { useChristmasStore } from "./christmas-store";
import { Snow } from "./christmas-snow";

const FLYBY_MS = 8000;
const SLEIGH_MS = 6400;
const THROW_AT = 3300;
const THROW_MS = 1300;
const LINE_AT = 4700;
const FADE_AT = 7200;

/** Positions are the element's centre, in viewport units. */
const place = (x: number, y: number, extra = "") => `translate(${x}vw, ${y}vh) translate(-50%, -50%) ${extra}`;

/**
 * The Christmas intro, about 8 seconds: a Mushie on its sled comes in from
 * the top right and heads down to the middle of the left side, slowing (never
 * stopping) in the middle, where it says "Merry Christmas!" and a friend hops
 * off with a present. The friend lands in the centre, the reminder fades in
 * under it, then both fade and the front page is left clean.
 * Both are Jack's own paintings of the Mushie (public/christmas/snow): the
 * flat drawn sleigh and box that flew here before looked like another game.
 * With today's wheel already spun there is nothing to remind anyone of: the
 * sleigh just passes, and the page is neither dimmed nor written over.
 * Transforms and opacity only; the whole layer unmounts when done.
 */
export function SantaFlyby({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation("common");
  // signed out, there is nothing to claim yet: Santa asks them to sign in instead
  const { isAuthenticated } = useAuthGuard();
  const opened = useChristmasStore((s) => (s.state && s.state.today !== null ? s.state.presents[s.state.today]?.status === "opened" : false));
  const sleigh = useRef<HTMLDivElement>(null);
  const gift = useRef<HTMLDivElement>(null);
  const dim = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLParagraphElement>(null);
  const [talking, setTalking] = useState(false);
  // (as it was when Santa took off: the calendar can be read again mid-flight)
  const [remind] = useState(() => !isAuthenticated || !opened);
  const finished = useRef(false);
  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onDone();
  };

  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const anims: Animation[] = [];
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, fn: () => void) => { timers.push(setTimeout(fn, ms)); };
    if (!reduced && sleigh.current) {
      anims.push(sleigh.current.animate([
        { transform: place(116, 4, "rotate(-10deg)"), easing: "cubic-bezier(0.25, 0.6, 0.35, 1)" },
        { transform: place(60, 30, "rotate(-5deg)"), offset: 0.36 },
        { transform: place(46, 36, "rotate(-3deg)"), offset: 0.6, easing: "cubic-bezier(0.5, 0, 0.85, 0.5)" },
        { transform: place(-22, 52, "rotate(-6deg)") },
      ], { duration: SLEIGH_MS, fill: "both" }));
      at(1900, () => setTalking(true));
      at(4300, () => setTalking(false));
    }
    if (!remind) {
      at(reduced ? 0 : SLEIGH_MS, finish);
      return () => { anims.forEach((a) => a.cancel()); timers.forEach(clearTimeout); };
    }
    // while the present is in the middle of the screen, the page behind it dims softly (so it reads as a moment of its
    // own, not something stuck over the page: the line under it sat on top of buttons)
    if (dim.current) {
      const total = reduced ? 4000 : FLYBY_MS;
      const a = (reduced ? 0 : THROW_AT) / total, b = (reduced ? 400 : THROW_AT + THROW_MS) / total, c = (reduced ? 3200 : FADE_AT) / total;
      anims.push(dim.current.animate([
        { opacity: 0, offset: 0 }, { opacity: 0, offset: a }, { opacity: 1, offset: b }, { opacity: 1, offset: c }, { opacity: 0, offset: 1 },
      ], { duration: total, fill: "both" }));
    }
    if (gift.current) {
      anims.push(gift.current.animate(reduced ? [
        { transform: place(50, 44, "scale(1)"), opacity: 0 },
        { transform: place(50, 44, "scale(1)"), opacity: 1, offset: 0.12 },
        { transform: place(50, 44, "scale(1)"), opacity: 1, offset: 0.8 },
        { transform: place(50, 44, "scale(1)"), opacity: 0 },
      ] : [
        // Hidden in the bag until the throw; then out of the bag (behind Santa,
        // mid-flight), turning toward you and landing big in the centre.
        { transform: place(55, 31, "scale(0.2) rotate(-40deg)"), opacity: 0, offset: 0 },
        { transform: place(55, 31, "scale(0.2) rotate(-40deg)"), opacity: 0, offset: THROW_AT / FLYBY_MS },
        { transform: place(54, 31, "scale(0.24) rotate(-36deg)"), opacity: 1, offset: (THROW_AT + 80) / FLYBY_MS, easing: "cubic-bezier(0.3, 0.7, 0.4, 1)" },
        { transform: place(50, 39, "scale(1.12) rotate(8deg)"), opacity: 1, offset: (THROW_AT + THROW_MS * 0.75) / FLYBY_MS, easing: "ease-out" },
        { transform: place(50, 44, "scale(1) rotate(0deg)"), opacity: 1, offset: (THROW_AT + THROW_MS) / FLYBY_MS },
        { transform: place(50, 44, "scale(1) rotate(0deg)"), opacity: 1, offset: FADE_AT / FLYBY_MS },
        { transform: place(50, 44, "scale(0.96) rotate(0deg)"), opacity: 0, offset: 1 },
      ], { duration: reduced ? 4000 : FLYBY_MS, fill: "both" }));
    }
    if (line.current) {
      const total = reduced ? 4000 : FLYBY_MS;
      const from = (reduced ? 600 : LINE_AT) / total;
      const fade = (reduced ? 3200 : FADE_AT) / total;
      anims.push(line.current.animate([
        { opacity: 0, transform: "translate(-50%, 8px)", offset: 0 },
        { opacity: 0, transform: "translate(-50%, 8px)", offset: from },
        { opacity: 1, transform: "translate(-50%, 0)", offset: Math.min(fade, from + 0.08) },
        { opacity: 1, transform: "translate(-50%, 0)", offset: fade },
        { opacity: 0, transform: "translate(-50%, 0)", offset: 1 },
      ], { duration: total, fill: "both" }));
    }
    at(reduced ? 4000 : FLYBY_MS, finish);
    return () => { anims.forEach((a) => a.cancel()); timers.forEach(clearTimeout); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="christmas-flyby" aria-live="polite">
      <Snow className="christmas-snow--screen" count={24} />
      <div ref={sleigh} className="christmas-sleigh" aria-hidden>
        <span className={`christmas-bubble ${talking ? "christmas-bubble--on" : ""}`}>{t("christmas.santa.hello")}</span>
        <img src="/christmas/snow/sled.webp" alt="" className="christmas-sleigh__ride" decoding="async" draggable={false} />
      </div>
      {remind && (
        <>
          <div ref={dim} className="christmas-flyby__dim" aria-hidden />
          <div ref={gift} className="christmas-thrown" aria-hidden>
            <img src="/christmas/snow/present.webp" alt="" className="christmas-thrown__gift" decoding="async" draggable={false} />
          </div>
          <p ref={line} className="christmas-thrown__line">{t(!isAuthenticated ? "christmas.santa.signIn" : "christmas.santa.claim")}</p>
        </>
      )}
      <button type="button" className="christmas-skip" onClick={finish}>{t("christmas.santa.skip")}</button>
    </div>
  );
}
