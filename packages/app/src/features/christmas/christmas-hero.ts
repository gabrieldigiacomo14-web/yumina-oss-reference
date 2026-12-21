import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useChristmasStore } from "./christmas-store";

export interface ChristmasHeroSlide {
  eventId: string;
  route: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  image: string;
  cover: string;
  cta: string;
}

/**
 * Discover's lead slide while Christmas Village is open (Jason, Dec 19): the village's own night painting, the
 * week's dates, the event's name and the four places in it. It opens the village.
 */
export function useChristmasHeroSlide(): ChristmasHeroSlide | null {
  const { t, i18n } = useTranslation("common");
  const state = useChristmasStore((s) => s.state);
  const active = !!state?.active;
  // The week's dates as the server has them (a testing site can move them), in the reader's language.
  const first = state?.presents[0]?.opensAt, last = state?.presents[state.presents.length - 1]?.opensAt;
  const language = i18n.language;
  return useMemo(() => {
    if (!active) return null;
    const day = (iso: string) => new Intl.DateTimeFormat(language, { month: "short", day: "numeric", timeZone: "America/New_York" }).format(new Date(iso));
    return {
      eventId: "christmas-2026",
      route: "/app/christmas",
      eyebrow: first && last ? `${day(first)} – ${day(last)}` : "",
      title: t("christmas.home.title"),
      subtitle: (["presents", "wishes", "hearth", "feast"] as const).map((place) => t(`christmas.tabs.${place}`)).join(" · "),
      image: "/christmas/village/wide-2560.webp",
      cover: "/christmas/village/tall-1000.webp",
      cta: t("christmas.home.goEvent"),
    };
  }, [active, first, last, language, t]);
}
