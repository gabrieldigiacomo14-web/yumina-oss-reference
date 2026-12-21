import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-router";
import { useAuthGuard } from "@/hooks/use-auth-guard";
import { useChristmasDecor } from "@/lib/christmas-decor";
import { PaintedMushie } from "./painted-mushie";
import { Snow } from "./christmas-snow";
import { presentReady, useChristmasStore } from "./christmas-store";

/**
 * The Christmas banner at the top of the home page: a shortcut to the event
 * page (/app/christmas), where the daily gift boxes and the wheel live. Mushie in a
 * Santa hat on the left, the presents banner's painted room on the right.
 */
export function ChristmasHomeBanner() {
  const { t, i18n } = useTranslation("common");
  const navigate = useNavigate();
  const { isAuthenticated } = useAuthGuard();
  const state = useChristmasStore((s) => s.state);
  const decor = useChristmasDecor();
  if (!state?.active) return null;
  const ready = isAuthenticated && presentReady(state);
  // The week's dates as the server has them (a testing site can move them), in the reader's language.
  const day = (iso: string) => new Intl.DateTimeFormat(i18n.language, { month: "short", day: "numeric", timeZone: "America/New_York" }).format(new Date(iso));
  const first = state.presents[0], last = state.presents[state.presents.length - 1];
  const range = first && last ? `${day(first.opensAt)} – ${day(last.opensAt)}` : "";

  return (
    <section className="christmas-home" aria-label={t("christmas.home.title")}>
      <div className="christmas-banner christmas-banner--link christmas-banner--home" role="link" tabIndex={0}
        onClick={() => void navigate({ to: "/app/christmas" })}
        onKeyDown={(e) => { if (e.key === "Enter") void navigate({ to: "/app/christmas" }); }}>
        {/* The presents banner's painted room (garland, the lit tree, a pile of presents) on the right. */}
        <div className="christmas-banner__painting" aria-hidden>
          <img src="/christmas/presents-banner.webp" alt="" className="christmas-banner__art" decoding="async" draggable={false} />
        </div>
        {decor && <Snow count={14} />}
        <PaintedMushie pose="present" className="christmas-banner__mushie" />
        <div className="christmas-banner__copy">
          <h2 className="christmas-banner__title">{t("christmas.home.title")}</h2>
          {range && <p className="christmas-banner__line">{range}</p>}
        </div>
        <span className="christmas-button christmas-banner__button">
          {ready && <span className="christmas-banner__dot" aria-hidden />}
          {t("christmas.home.goEvent")}
        </span>
      </div>
    </section>
  );
}
