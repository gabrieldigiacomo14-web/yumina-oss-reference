import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useChristmasDecor } from "@/lib/christmas-decor";
import { useChatStore } from "@/stores/chat";
import { useUserProfileStore } from "@/stores/user-profile";
import { PresentGlyph } from "./christmas-art";
import { SantaFlyby } from "./christmas-flyby";
import { makeupReady, presentReady, useChristmasStore } from "./christmas-store";
import { script } from "./type";
import { WheelScene } from "./wheel-scene";
import "./christmas.css";
import { turnoverSpread } from "./turnover";

const REFRESH_MS = 5 * 60_000;
/** After this the event code stays quiet (no requests) until it is removed. */
const EVENT_OVER_AT = Date.parse("2027-01-05T00:00:00Z");
/** Santa flies at most once per page load, and once per day (US Eastern, when the presents turn over). */
let flybyShown = false;
const FLYBY_KEY = "yumina:christmas-flyby-day";
const easternDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
function flownToday(): boolean {
  try { return localStorage.getItem(FLYBY_KEY) === easternDay(); } catch { return false; }
}
function markFlown(): void {
  try { localStorage.setItem(FLYBY_KEY, easternDay()); } catch { /* private mode: once per page load still holds */ }
}

/** Loads the calendar once per account, sends Santa across the screen, and keeps the calendar current. */
export function ChristmasBoot() {
  const accountKey = useUserProfileStore((s) => s.profile?.id ?? "guest");
  const load = useChristmasStore((s) => s.load);
  const active = useChristmasStore((s) => !!s.state?.active);
  const decor = useChristmasDecor();
  const [flying, setFlying] = useState(false);
  const [over] = useState(() => Date.now() > EVENT_OVER_AT);

  useEffect(() => { if (!over) void load(accountKey); }, [accountKey, load, over]);
  // Keep "today" current. Background tabs and a sleeping computer pause timers,
  // so a tab left open overnight would still show yesterday's present as opened.
  // Ask again every few minutes, whenever the tab comes back into view, and
  // right when the next present opens.
  const nextOpensAt = useChristmasStore((s) => s.state?.presents.find((p) => Date.parse(p.opensAt) > Date.now())?.opensAt ?? s.state?.endsAt ?? null);
  useEffect(() => {
    if (over || !active) return;
    const refresh = () => { if (document.visibilityState === "visible") void load(accountKey, true); };
    const id = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [active, over, accountKey, load]);
  useEffect(() => {
    if (over || !nextOpensAt) return;
    // Every open tab waits for the same instant: spread them over a minute so they don't all ask at once.
    const wait = Date.parse(nextOpensAt) - Date.now() + 2_000 + turnoverSpread();
    // setTimeout can't wait longer than ~24.8 days; the interval covers anything further out.
    if (!(wait > 0) || wait > 2_000_000_000) return;
    const id = setTimeout(() => void load(accountKey, true), wait);
    return () => clearTimeout(id);
  }, [over, nextOpensAt, accountKey, load]);
  // The first reply of the event lets today's present open: ask again as soon as it lands.
  useEffect(() => {
    if (over) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = useChatStore.subscribe((now, before) => {
      if (!before.isStreaming || now.isStreaming) return;
      const state = useChristmasStore.getState().state;
      if (!state?.active || state.guest || state.played) return;
      clearTimeout(timer);
      timer = setTimeout(() => void load(accountKey, true), 1500);
    });
    return () => { unsubscribe(); clearTimeout(timer); };
  }, [over, accountKey, load]);
  // The intro: Santa flies across the first time the site is opened each day.
  useEffect(() => {
    if (!active || !decor || flybyShown || flownToday()) return;
    // A card's own play screen belongs to its creator: no Santa over a story.
    const path = window.location.pathname;
    if (path.startsWith("/app/chat/") || path.startsWith("/app/preview/")) return;
    // It starts a moment later (not inside the effect itself); marking it shown only then means a cancelled
    // run (React runs effects twice in development) doesn't use up the one flight. It also waits until the page has finished loading (no loading spinner left on screen), so Santa never flies
    // over a half-loaded page; after ten seconds it stops waiting.
    const since = Date.now();
    let id = 0;
    const loading = () => document.readyState !== "complete" || Array.from(document.querySelectorAll(".animate-spin")).some((e) => {
      const r = e.getBoundingClientRect();
      return r.width >= 24 && r.bottom > 0 && r.top < window.innerHeight;
    });
    // Nor over a popup (the welcome window a new account sees first): it waits for that to be closed, and if it
    // stays open a whole minute, Santa skips this visit (and comes the next time the site is opened).
    // (nor over the village lighting up the first time it is opened: .xv-intro-skip covers it while it plays)
    // (only one that is on screen: the phone menu is a dialog too, kept off screen while closed)
    // (the welcome box a new account sees on the home page is not a dialog element: it is the hub onboarding overlay)
    const popupOpen = () => Array.from(document.querySelectorAll("[role=dialog], .hub-onboarding, .modal-backdrop:not(.mobile-nav-backdrop--closed), .xv-intro-skip")).some((d) => {
      const r = d.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth && getComputedStyle(d).visibility !== "hidden";
    });
    const tryStart = () => {
      if (popupOpen()) { if (Date.now() - since < 60_000) id = window.setTimeout(tryStart, 400); return; }
      if (loading() && Date.now() - since < 10_000) { id = window.setTimeout(tryStart, 250); return; }
      // (a last look just before take-off: a popup may have opened meanwhile)
      id = window.setTimeout(() => { if (popupOpen()) { tryStart(); return; } flybyShown = true; markFlown(); setFlying(true); }, 400);
    };
    // (the first look waits a moment: a new account's welcome popup opens two or three seconds after the page)
    id = window.setTimeout(tryStart, 3500);
    return () => clearTimeout(id);
  }, [active, decor]);

  return (
    <>
      {flying && <SantaFlyby onDone={() => setFlying(false)} />}
      <ChristmasPopup />
    </>
  );
}

/** The top-bar gift: opens the daily gifts, with a dot when today's present is ready. */
export function ChristmasTopBarEntry() {
  const { t } = useTranslation("common");
  const state = useChristmasStore((s) => s.state);
  const setPopup = useChristmasStore((s) => s.setPopup);
  if (!state?.active) return null;
  return (
    <button type="button" className="christmas-entry" onClick={() => setPopup("calendar")} title={t("christmas.calendar.title")} aria-label={t("christmas.calendar.title")}>
      <PresentGlyph className="h-6 w-6" />
      {(presentReady(state) || makeupReady(state)) && <span className="christmas-entry__dot" aria-hidden />}
    </button>
  );
}

/** The popup the top bar opens anywhere on the site: the wheel, as at the village (wheel-scene.tsx). */
function ChristmasPopup() {
  const { t, i18n } = useTranslation("common");
  const popup = useChristmasStore((s) => s.popup);
  const setPopup = useChristmasStore((s) => s.setPopup);
  const state = useChristmasStore((s) => s.state);
  if (!state || !popup) return null;
  return (
    <Dialog open onOpenChange={(next) => { if (!next) setPopup(null); }}>
      <DialogContent className="christmas-card xv-type max-h-[90vh] w-[calc(100%-1.5rem)] max-w-[480px] overflow-y-auto p-0" overlayClassName="christmas-overlay" data-script={script(i18n.language)} aria-describedby={undefined}>
        <DialogTitle className="sr-only">{t("christmas.tabs.presents")}</DialogTitle>
        <WheelScene card onLeave={() => setPopup(null)} />
      </DialogContent>
    </Dialog>
  );
}
