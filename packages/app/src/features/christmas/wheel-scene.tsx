import { useCallback, useMemo, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { ChevronRight, Loader2 } from "lucide-react";
import { useAuthGuard } from "@/hooks/use-auth-guard";
import { feedback } from "@/lib/feedback";
import { PrizeWheel } from "./prize-wheel";
import { Snow } from "./christmas-snow";
import { usePrizeSpin } from "./use-prize-spin";
import { makeupReady, presentReady, useChristmasStore, type ChristmasState } from "./christmas-store";
import { village } from "./snow-world/village";
import "./type";
import "./wheel-scene.css";

/**
 * Close up at the prize wheel in the village, with the week's days below. Beside it the small Mushie of the first
 * drawing, its hands on the rim: it pushes when the wheel is spun (Jason, Dec 19: the bigger one that stood there
 * with a ticket and a speech note was the ugly part).
 * card: the same thing inside the popup the top bar opens anywhere on the site.
 */
export function WheelScene({ card = false, onLeave }: { card?: boolean; /** Called when a button takes the player off to sign in or to a story. */ onLeave?: () => void }) {
  const { t } = useTranslation("common");
  const state = useChristmasStore((s) => s.state);
  const { isAuthenticated, requireAuth } = useAuthGuard();
  const navigate = useNavigate();
  const here = useRouterState({ select: (s) => s.location.pathname });
  const onBlocked = useCallback(() => {}, []); // (the calendar was asked again: the line says what is missing)
  const onFailed = useCallback(() => feedback.error(t("christmas.failed")), [t]);
  const spin = usePrizeSpin({ onBlocked, onFailed });
  const member = isAuthenticated && !state?.guest;
  const ready = presentReady(state), makeup = makeupReady(state);
  const can = member && (ready || makeup || spin.busy);
  const won = spin.phase === "done" ? spin.won : null;

  if (!state) return null;
  const pull = () => {
    if (!isAuthenticated) { onLeave?.(); requireAuth("spin the Christmas wheel"); return; }
    if (spin.phase === "done") spin.again();
    void spin.start().then(() => village.world?.cheer());
  };
  // The one line under the wheel: what was won, or the one thing still in the way. Nothing when the button says it all.
  const todays = state.today === null ? null : state.presents[state.today];
  const line = won !== null ? null
    : !state.active && state.presents.every((p) => p.status !== "later") ? t("christmas.calendar.over")
      : !member || ready || makeup || spin.busy ? null
        : todays?.status === "opened" ? t(todays.day === state.presents.length - 1 ? "christmas.calendar.lastDone" : "christmas.calendar.comeBack")
          : !state.played ? t("christmas.calendar.playFirst") : null;

  return (
    <div className={`wheel-scene ${card ? "wheel-scene--card" : ""}`}>
      {card && <Snow count={14} />}
      <div className="wheel-scene__stage">
        <button type="button" className="wheel-scene__wheel" onClick={() => { if (can && !spin.busy) pull(); }} tabIndex={-1} aria-hidden>
          <PrizeWheel slices={spin.slices.length ? spin.slices : state.wheel} turn={spin.turn} spinning={spin.phase === "spinning"} />
        </button>
        <img src="/christmas/npc/host.webp" alt="" className={`wheel-scene__host ${spin.phase === "spinning" ? "is-pushing" : won !== null ? "is-glad" : ""}`} draggable={false} />
        {won !== null && <Burst />}
      </div>
      <div className="wheel-scene__act" role="status">
        {won !== null ? <p className="wheel-scene__won">{t("christmas.calendar.got", { n: won })}</p> : line && <p className="wheel-scene__line">{line}</p>}
        {!state.active ? null : !member ? (
          <button type="button" className="christmas-button" onClick={() => { onLeave?.(); requireAuth("spin the Christmas wheel"); }}>{t("christmas.calendar.signInButton")}</button>
        ) : ready || makeup || spin.busy ? (
          <button type="button" className="christmas-button" aria-disabled={spin.busy} onClick={() => { if (!spin.busy) pull(); }}>
            {spin.phase === "asking" && <Loader2 className="h-4 w-4 animate-spin" />}{t(!ready && makeup && !spin.busy ? "christmas.calendar.makeUp" : "christmas.wheel.spin")}
          </button>
        ) : !state.played ? (
          <button type="button" className="christmas-button" onClick={() => { onLeave?.(); void navigate({ to: "/app" }); }}>{t("christmas.page.findStory")}</button>
        ) : null}
      </div>
      <Week state={state} />
      {card && !here.startsWith("/app/christmas") && (
        <button type="button" className="wheel-scene__more" onClick={() => { onLeave?.(); void navigate({ to: "/app/christmas" }); }}>{t("christmas.home.title")}<ChevronRight className="h-4 w-4" /></button>
      )}
    </div>
  );
}

/**
 * The week, one bead a day on a gold thread: the date in it, and under it what that day gave.
 * (Jason, Dec 19: the row of painted gift boxes looked like a game from fifteen years ago.)
 */
function Week({ state }: { state: ChristmasState }) {
  const { t, i18n } = useTranslation("common");
  const fmt = useMemo(() => ({
    day: new Intl.DateTimeFormat(i18n.language, { day: "numeric", timeZone: "America/New_York" }),
    full: new Intl.DateTimeFormat(i18n.language, { month: "long", day: "numeric", timeZone: "America/New_York" }),
  }), [i18n.language]);
  return (
    <ol className="wheel-week">
      {state.presents.map((p) => {
        const at = new Date(p.opensAt), makeUp = p.status === "missed" && !!state.makeupsLeft;
        const note = p.status === "opened" && p.won !== null ? `+${p.won}` : p.status === "missed" ? t(makeUp ? "christmas.calendar.canMakeUp" : "christmas.calendar.missed") : p.status === "today" ? t("christmas.calendar.today") : "";
        return (
          <li key={p.day} className={`wheel-week__day wheel-week__day--${makeUp ? "makeup" : p.status}`} aria-label={`${fmt.full.format(at)}${note ? `: ${note}` : ""}${p.double ? " ×2" : ""}`}>
            <span className="wheel-week__bead" aria-hidden>
              {fmt.day.formatToParts(at).find((x) => x.type === "day")?.value}
              {p.double && <em>×2</em>}
            </span>
            <span className="wheel-week__note" aria-hidden>{note}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Gold stars and snow thrown up round the wheel when it stops. */
export function Burst({ count = 22 }: { count?: number }) {
  return (
    <span className="xv-burst" aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const a = (i / count) * 360 + (i % 3) * 7, far = 130 + ((i * 53) % 110);
        return <i key={i} className={i % 3 === 0 ? "xv-burst__star" : i % 3 === 1 ? "xv-burst__red" : "xv-burst__snow"} style={{ "--x": `${Math.cos((a * Math.PI) / 180) * far}px`, "--y": `${Math.sin((a * Math.PI) / 180) * far - 40}px`, "--d": `${(i % 5) * 35}ms` } as CSSProperties} />;
      })}
    </span>
  );
}
