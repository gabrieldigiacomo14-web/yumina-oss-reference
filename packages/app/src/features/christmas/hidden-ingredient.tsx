import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "@tanstack/react-router";
import { Flame } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAuthGuard } from "@/hooks/use-auth-guard";
import { feedback } from "@/lib/feedback";
import { useChristmasSeason } from "@/lib/christmas-decor";
import { useChatStore } from "@/stores/chat";
import { useUserProfileStore } from "@/stores/user-profile";
import { FIND_PLACES, FIND_PLACES_PHONE, findSpotFor } from "./find-spots";
import { INGREDIENT_IMG, TREAT_IMG } from "./food-images";
import { IngredientIcon } from "./hearth-art";
import { INGREDIENTS, useHearthStore, type Ingredient } from "./hearth-store";
import { Snow } from "./christmas-snow";
import "./hidden-ingredient.css";
import { turnoverSpread } from "./turnover";

/** How often the hidden ingredients are checked again (a new day brings new ones). */
const REFRESH_MS = 10 * 60_000;

/**
 * Christmas 2026, The Golden Hearth: today's hidden ingredients. Each day a
 * few hide on pages around the site (Discover, Library, Community, Profile), in different places for each player. On a page that has
 * one, a small sparkling sack sits at the edge of the screen; clicking it
 * picks the ingredient up and a popup says what it was ("You found milk!").
 * Signed-in players during the event only, never over a story.
 */
export function HiddenIngredient() {
  const { t, i18n } = useTranslation("common");
  const { isAuthenticated } = useAuthGuard();
  // Outside the Christmas season nothing is asked of the server.
  const season = useChristmasSeason();
  const accountKey = useUserProfileStore((s) => s.profile?.id ?? "guest");
  const state = useHearthStore((s) => s.state);
  const load = useHearthStore((s) => s.load);
  const pickUp = useHearthStore((s) => s.pickUp);
  const busy = useHearthStore((s) => s.busy);
  const { pathname } = useLocation();
  const phone = usePhone();
  const [found, setFound] = useState<{ ingredient: Ingredient; foundToday: number; findsPerDay: number } | null>(null);

  // During the event, fetch the treat and ingredient pictures in the background once the page is
  // idle, so the pantry, the recipes and the "You found milk!" popup show them at once (and a
  // picture never sits as a broken box while it's still coming in).
  useEffect(() => {
    if (!season) return;
    const load = () => [...Object.values(INGREDIENT_IMG), ...Object.values(TREAT_IMG)].forEach((src) => { const img = new Image(); img.decoding = "async"; img.src = src; });
    const idle = window.requestIdleCallback ? window.requestIdleCallback(load, { timeout: 4000 }) : window.setTimeout(load, 2000);
    return () => { if (window.cancelIdleCallback) window.cancelIdleCallback(idle); else window.clearTimeout(idle); };
  }, [season]);

  useEffect(() => {
    if (!isAuthenticated || !season) return;
    void load(accountKey);
    const id = window.setInterval(() => { if (document.visibilityState === "visible") void load(accountKey, true); }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [isAuthenticated, season, accountKey, load]);

  // New sacks at midnight Eastern, none after the week: reload right then, not on the next 10-minute tick.
  const turnover = state?.nextDayAt ?? (state?.active ? state.endsAt : null);
  useEffect(() => {
    if (!isAuthenticated || !season || !turnover) return;
    // Every open tab waits for the same instant: spread them over a minute so they don't all ask at once.
    const wait = Date.parse(turnover) - Date.now() + 2_000 + turnoverSpread();
    if (!(wait > 0) || wait > 2 ** 31 - 1) return;
    const id = window.setTimeout(() => void load(accountKey, true), wait);
    return () => window.clearTimeout(id);
  }, [turnover, isAuthenticated, season, accountKey, load]);

  // A story reply gathers ingredients (by minutes played), but nothing on the story says so. Whenever
  // the Hearth's state is read again and today's gathered count went up (same account, same day),
  // say what came in: "+1 milk for The Golden Hearth (3 of 5 today)", or "+2 ingredients ..." when
  // more than one did. It watches the state itself, so it doesn't matter which reload brought it.
  useEffect(() => {
    if (!isAuthenticated || !season) return;
    return useHearthStore.subscribe((now, before) => {
      const a = before.state, b = now.state;
      if (!a?.today || !b?.today || !a.pantry || !b.pantry || a.guest || b.guest) return;
      if (now.loadedFor !== before.loadedFor || a.nextDayAt !== b.nextDayAt) return;
      const got = b.today.gathered - a.today.gathered;
      if (got <= 0) return;
      const ups = INGREDIENTS.filter((k) => (b.pantry![k] ?? 0) > (a.pantry![k] ?? 0));
      feedback.notice(got === 1 && ups.length === 1
        ? t("christmas.find.gathered", { ingredient: t(`christmas.hearth.ing.${ups[0]}`).toLowerCase(), n: b.today.gathered, cap: b.dailyCap })
        : t("christmas.find.gatheredMany", { count: got, n: b.today.gathered, cap: b.dailyCap }));
    });
  }, [isAuthenticated, season, t]);

  // After a story reply, read the state again (twice: the server saves the reply's play a moment
  // after the text finishes, sometimes a little later). The effect above announces what came in.
  useEffect(() => {
    if (!isAuthenticated || !season) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const unsubscribe = useChatStore.subscribe((now, before) => {
      if (!before.isStreaming || now.isStreaming) return;
      const s = useHearthStore.getState().state;
      if (!s?.active || s.guest || !s.today || s.today.gathered >= s.dailyCap) return;
      timers.splice(0).forEach(clearTimeout);
      timers.push(setTimeout(() => void load(accountKey, true), 2000), setTimeout(() => void load(accountKey, true), 8000));
    });
    return () => { unsubscribe(); timers.forEach(clearTimeout); };
  }, [isAuthenticated, season, accountKey, load]);

  // A goal of the shared fire that you can have is collected for you, wherever on the site you are
  // (also in the days after the week, once the Hearth page has read its state).
  const claimGlow = useHearthStore((s) => s.claimGlow);
  const glowTried = useRef(new Map<string, number>());
  useEffect(() => {
    if (!isAuthenticated || busy || !state || state.guest || !state.glowOpen) return;
    const i = state.goals.findIndex((g) => g.claimable);
    const goal = state.goals[i];
    if (!goal) return;
    // Another server can be a few seconds behind on the count: after a "not yet", leave it a minute.
    const key = `${accountKey}:${i}`;
    if (Date.now() - (glowTried.current.get(key) ?? 0) < 60_000) return;
    glowTried.current.set(key, Date.now());
    void claimGlow(i).then((r) => {
      if (r.ok) feedback.notice(t("christmas.hearth.glowPaid", { goal: new Intl.NumberFormat(i18n.language).format(goal.goal), n: r.amount }));
    });
  }, [state, busy, isAuthenticated, accountKey, claimGlow, t, i18n.language]);

  const spot = findSpotFor(pathname);
  const here = season && isAuthenticated && state?.active && !state.guest && spot ? state.finds?.find((f) => f.spot === spot) : undefined;

  const onPick = async () => {
    if (!here || busy) return;
    const r = await pickUp(here.spot);
    if (r.ok) setFound({ ingredient: r.ingredient, foundToday: r.foundToday, findsPerDay: r.findsPerDay });
    // Taken already, a new day or the end of the week: the reload that follows just removes the sack.
    else if (r.code !== "BUSY" && r.code !== "HEARTH_ALREADY_FOUND" && r.code !== "HEARTH_NOTHING_HERE" && r.code !== "HEARTH_CLOSED") feedback.error(t("christmas.find.failed"));
    else void load(accountKey, true);
  };

  return (
    <>
      {here && (
        <button
          key={`${here.spot}-${here.slot}`}
          type="button"
          className="hidden-find"
          style={(phone ? FIND_PLACES_PHONE : FIND_PLACES)[here.slot % FIND_PLACES.length]}
          aria-label={t("christmas.find.label")}
          title={t("christmas.find.label")}
          onClick={() => void onPick()}
        >
          <SackGlyph />
        </button>
      )}
      {found && (
        <Dialog open onOpenChange={(next) => { if (!next) setFound(null); }}>
          <DialogContent className="christmas-card hidden-find__card max-w-[380px] w-[calc(100%-1.5rem)] p-0" overlayClassName="christmas-overlay">
            <div className="hidden-find__popup">
              <Snow count={14} />
              <span className="hidden-find__big" aria-hidden><IngredientIcon kind={found.ingredient} className="h-full w-full" /></span>
              <DialogTitle className="christmas-title">{t("christmas.find.title", { ingredient: t(`christmas.hearth.ing.${found.ingredient}`).toLowerCase() })}</DialogTitle>
              <DialogDescription className="christmas-line">
                {t("christmas.find.line")} {found.foundToday < found.findsPerDay
                  ? t("christmas.find.more", { n: found.foundToday, all: found.findsPerDay })
                  : t("christmas.find.all", { all: found.findsPerDay })}
              </DialogDescription>
              <div className="hidden-find__buttons">
                <Link to="/app/christmas" search={{ tab: "hearth" }} className="christmas-button" onClick={() => setFound(null)}>
                  <Flame className="h-4 w-4" />{t("christmas.hearth.goTo")}
                </Link>
                <button type="button" className="hidden-find__later" onClick={() => setFound(null)}>
                  {found.foundToday < found.findsPerDay ? t("christmas.find.keepLooking") : t("christmas.find.close")}
                </button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

/** Narrow screens, where the sack peeks in from the edge instead. */
function usePhone(): boolean {
  const [phone, setPhone] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 640px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const on = () => setPhone(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return phone;
}

/** A small burlap sack tied with red ribbon, a gold sparkle on it: something is inside. */
function SackGlyph() {
  return (
    <svg viewBox="0 0 40 40" className="hidden-find__sack" aria-hidden xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="20" cy="36.5" rx="11" ry="2.2" fill="#000" opacity="0.3" />
      <path d="M13 14 C8 18 7 26 9 31 C11 36 29 36 31 31 C33 26 32 18 27 14 Z" fill="#C99A5B" />
      <path d="M13 14 C10 19 10 27 12 32 C13.5 34.5 16 35.2 18 35.4 C14 31 13.6 21 16 14 Z" fill="#A8793F" opacity="0.6" />
      <path d="M12 10 C14 7 17 9 20 8 C23 9 26 7 28 10 L27 14 H13 Z" fill="#D9AE6E" />
      <path d="M12.5 14.5 H27.5" stroke="#C8453C" strokeWidth="3" strokeLinecap="round" />
      <path d="M20 14.5 C17 18 14 17.5 15 15.5 M20 14.5 C23 18 26 17.5 25 15.5" stroke="#C8453C" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M24 22 l1.4 3 3 .4-2.2 2.1.6 3-2.8-1.5-2.8 1.5.6-3-2.2-2.1 3-.4z" fill="#F2C66B" />
      <path d="M33 6 l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9z" fill="#F7D774" />
      <path d="M7 9 l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z" fill="#F7D774" opacity="0.8" />
    </svg>
  );
}
