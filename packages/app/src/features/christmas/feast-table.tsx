import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronsLeft, ChevronsRight, Search, Star } from "lucide-react";
import { useAuthGuard } from "@/hooks/use-auth-guard";
import { useUserProfileStore } from "@/stores/user-profile";
import { TREAT_PLATE_IMG } from "./food-images";
import { TreatIcon } from "./hearth-art";
import { useHearthStore, type RecipeId } from "./hearth-store";
import {
  BASE_H, BASE_W, SEAT_PAGE, dishSlots, fetchFeastSummary, fetchSeats, seatDishes, seatPose, seatScale,
  type FeastSummary, type SeatPage,
} from "./feast-seats";
import "./feast.css";

const REFRESH_MS = 30_000;
/** While the reader's own new treat is on its way to the table, the page looks again this often, for this many looks. */
const SOON_MS = 5_000;
const SOON_LOOKS = 18;
/** A seat page is asked for at most this often. */
const RETRY_MS = 5_000;
const RECIPES: RecipeId[] = ["cocoa", "gingerbread", "cookies", "eggnog", "yule", "tart"];
/** Seats drawn beyond each edge of the screen, so a quick scroll doesn't show gaps. */
const BUFFER = 3;
/**
 * Seats are added and removed in groups of this many: every change to the page makes the browser
 * re-check the site's page-wide styles, so fewer, bigger changes scroll more smoothly.
 */
const GROUP = 4;

/**
 * Christmas 2026, The Feast Table, laid out like the Thanksgiving canteen:
 * one long table where everyone who baked has a seat with their own mushie
 * (happily eating, in its official colors), every treat they baked on the
 * table in front of them, and their name under it. Your own place is pinned
 * on the left. Only the seats near the screen are drawn, and they arrive from
 * the server in pages of SEAT_PAGE as you get near them, so tens of thousands
 * of seats cost about what a dozen do.
 */
/** How big the room is drawn: as tall as the page allows (room left above it for the ceiling and the tabs), never
 *  so wide on a phone that a seat is wider than the screen. */
function roomScale(w: number, h: number): number {
  const byHeight = (h - (w <= 760 ? 250 : w <= 1100 ? 240 : 150)) / BASE_H; // (on a tablet your place wraps under the count) // (on a phone the tabs, the count and your place stack up)
  const byWidth = w / (BASE_W * 1.15);
  return Math.round(Math.min(1.4, byWidth, Math.max(0.62, byHeight)) * 100) / 100;
}

export function FeastTable({ onHearth }: { onHearth: () => void }) {
  const { t, i18n } = useTranslation("common");
  const [touch] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const { isAuthenticated, requireAuth } = useAuthGuard();
  const accountKey = useUserProfileStore((s) => s.profile?.id ?? "guest");
  const hearth = useHearthStore((s) => s.state);
  const loadHearth = useHearthStore((s) => s.load);

  const [summary, setSummary] = useState<FeastSummary | null>(null);
  const [failed, setFailed] = useState(false);
  // The room fills the page: its size follows the height there is (and the width, on a phone)
  const section = useRef<HTMLElement>(null);
  const [k, setK] = useState(() => seatScale(window.innerWidth));
  const W = BASE_W * k;
  const scroller = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<[number, number]>([0, 8]);
  const [pages, setPages] = useState<Map<number, SeatPage>>(() => new Map());
  const loading = useRef(new Set<number>());
  /** When each seat page was last asked for, and when the summary last arrived. */
  const triedAt = useRef(new Map<number, number>());
  const summaryAt = useRef(0);
  const [viewW, setViewW] = useState(0);
  const [glow, setGlow] = useState<number | null>(null);

  // ── data ──
  const loadSummary = useCallback(async () => {
    try {
      const s = await fetchFeastSummary();
      summaryAt.current = Date.now();
      setSummary(s);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    void loadSummary();
    void loadHearth(accountKey, true);
    const id = window.setInterval(() => { if (document.visibilityState === "visible") void loadSummary(); }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [loadSummary, loadHearth, accountKey]);

  const seatCount = summary?.seats ?? 0;
  // Fetch the pages the drawn seats need: missing ones, ones asked for before the latest summary
  // (people keep baking, so a seat's treats grow), and ones shorter than the summary says (new
  // seats join the end). A page is asked for at most once every few seconds, so a page that keeps
  // coming back short (a cached or lagging answer) can't be fetched in a loop.
  useEffect(() => {
    if (!seatCount) return;
    const first = Math.floor(range[0] / SEAT_PAGE), last = Math.floor(Math.min(range[1] - 1, seatCount - 1) / SEAT_PAGE);
    const now = Date.now();
    for (let p = first; p <= last; p++) {
      const have = pages.get(p);
      const tried = triedAt.current.get(p) ?? 0;
      const old = tried < summaryAt.current;
      const short = have && have.from + have.seats.length < Math.min(seatCount, (p + 1) * SEAT_PAGE);
      if (have && !old && !short) continue;
      if (loading.current.has(p) || now - tried < RETRY_MS) continue;
      loading.current.add(p);
      triedAt.current.set(p, now);
      fetchSeats(p * SEAT_PAGE, SEAT_PAGE)
        .then((page) => {
          // Never swap a page for a shorter one (a replica a moment behind).
          setPages((prev) => {
            const had = prev.get(p);
            if (had && had.seats.length > page.seats.length) return prev;
            return new Map(prev).set(p, page);
          })
        })
        .catch(() => { /* tried again on the next scroll or refresh */ })
        .finally(() => { loading.current.delete(p); });
    }
  }, [range, seatCount, pages, summary]);

  // ── which seats are on screen ──
  const measure = useCallback(() => {
    const box = scroller.current;
    if (!box) return;
    const a = Math.max(0, Math.floor((box.scrollLeft / W - BUFFER) / GROUP) * GROUP);
    const b = Math.ceil(((box.scrollLeft + box.clientWidth) / W + BUFFER) / GROUP) * GROUP;
    setRange((old) => (old[0] === a && old[1] === b ? old : [a, b]));
  }, [W]);
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    let frame = 0;
    // While the table moves, the page's falling snow, swinging ornaments and playing Mushies hold still: their
    // animations otherwise ask for a style pass on every frame the page is busy adding seats, which
    // halved the frame rate on a slow computer. They carry on a quarter second after the table stops.
    // The class goes on the snow and garland layers themselves, not the page, so switching it
    // re-checks only those few elements.
    let still = 0;
    const layers = () => document.querySelectorAll(".christmas-page-snow, .christmas-garland, .christmas-snow, .xmas-backdrop");
    const hold = (on: boolean) => layers().forEach((el) => el.classList.toggle("is-still", on));
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; measure(); });
      if (!still) hold(true);
      window.clearTimeout(still);
      still = window.setTimeout(() => { still = 0; hold(false); }, 250);
    };
    // The mouse wheel walks along the table, until an end, where the page scrolls again.
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = box.scrollWidth - box.clientWidth;
      if ((e.deltaY < 0 && box.scrollLeft <= 0) || (e.deltaY > 0 && box.scrollLeft >= max - 1)) return;
      e.preventDefault();
      box.scrollLeft += e.deltaY;
    };
    const ro = new ResizeObserver(() => { setViewW(box.clientWidth); measure(); });
    box.addEventListener("scroll", onScroll, { passive: true });
    box.addEventListener("wheel", onWheel, { passive: false });
    ro.observe(box);
    setViewW(box.clientWidth);
    measure();
    return () => { box.removeEventListener("scroll", onScroll); box.removeEventListener("wheel", onWheel); ro.disconnect(); cancelAnimationFrame(frame); window.clearTimeout(still); hold(false); };
  }, [measure]);
  // indoors: the page's falling snow stops at the door
  useEffect(() => {
    document.documentElement.classList.add("feast-indoors");
    return () => document.documentElement.classList.remove("feast-indoors");
  }, []);
  // Resizing keeps the same seat in the middle.
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const onResize = () => setK((old) => {
      const next = roomScale(el.clientWidth, el.clientHeight);
      if (Math.abs(next - old) < 0.01) return old;
      const box = scroller.current;
      if (box) { const mid = (box.scrollLeft + box.clientWidth / 2) / (BASE_W * old); requestAnimationFrame(() => { box.scrollLeft = mid * BASE_W * next - box.clientWidth / 2; }); }
      return next;
    });
    const ro = new ResizeObserver(onResize);
    ro.observe(el);
    onResize();
    return () => ro.disconnect();
  }, []);

  // ── drag to walk (mouse) ──
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    drag.current = { x: e.clientX, left: scroller.current!.scrollLeft, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 4) { d.moved = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }
    if (d.moved) scroller.current!.scrollLeft = d.left - dx;
  };
  const onPointerUp = () => { drag.current = null; };

  // ── moving along ──
  const goTo = (i: number, flash = false) => {
    const box = scroller.current;
    if (!box) return;
    const left = Math.max(0, (i + 0.5) * W - box.clientWidth / 2);
    // A long jump goes straight there: gliding past thousands of seats would draw and fetch them all.
    box.scrollTo({ left, behavior: Math.abs(left - box.scrollLeft) > box.clientWidth * 2 ? "auto" : "smooth" });
    if (flash) { setGlow(i); window.setTimeout(() => setGlow((g) => (g === i ? null : g)), 2600); }
  };
  const mySeat = summary?.mySeat ?? null;
  const findMine = () => { if (mySeat !== null) goTo(mySeat, true); };
  const toStart = () => { const box = scroller.current; box?.scrollTo({ left: 0, behavior: box.scrollLeft > box.clientWidth * 2 ? "auto" : "smooth" }); };
  const toNewest = () => { if (seatCount > 0) goTo(seatCount - 1); };
  // Keys on the focused table: arrows a seat, Page Up/Down a screen, Home the start, End the newest seat.
  const onKeyDown = (e: React.KeyboardEvent) => {
    const box = scroller.current;
    if (!box) return;
    const by = (dx: number) => { e.preventDefault(); box.scrollBy({ left: dx, behavior: "smooth" }); };
    switch (e.key) {
      case "ArrowRight": return by(W);
      case "ArrowLeft": return by(-W);
      case "PageDown": return by(box.clientWidth * 0.9);
      case "PageUp": return by(-box.clientWidth * 0.9);
      case "Home": e.preventDefault(); return toStart();
      case "End": e.preventDefault(); return toNewest();
    }
  };

  const total = summary?.total ?? 0;
  const num = (n: number) => new Intl.NumberFormat(i18n.language).format(n);
  const signedIn = isAuthenticated && hearth && !hearth.guest;
  const baked = signedIn ? hearth.baked : undefined;
  const myCount = baked ? RECIPES.reduce((a, id) => a + (baked[id] ?? 0), 0) : 0;
  // Their own treats are not all on the table yet (a new one reaches it some seconds after it is baked): look again
  // sooner than the usual half minute, so it is there when they walk over from the hearth. Not for ever: a treat
  // that never comes (its baker hidden from the table) leaves the usual pace.
  const waiting = !!signedIn && myCount > 0 && (mySeat === null || (summary?.mine?.length ?? 0) < myCount);
  useEffect(() => {
    if (!waiting) return;
    let looks = 0;
    const id = window.setInterval(() => {
      if (++looks > SOON_LOOKS) { window.clearInterval(id); return; }
      if (document.visibilityState === "visible") void loadSummary();
    }, SOON_MS);
    return () => window.clearInterval(id);
  }, [waiting, loadSummary]);
  const recipes = summary?.recipes ?? RECIPES;
  const H = BASE_H * k;
  // At least the width of the view, so a short table still fills it.
  const stripW = Math.max(seatCount * W, viewW);

  // Seats near the screen; past the last baker, empty places keep the room (lights, cloth, candles)
  // going to the edge of the view, so a short or empty table never ends in a blank box.
  const viewSeats = Math.ceil((viewW || 1440) / W);
  const drawn: number[] = [];
  for (let i = range[0]; i < Math.min(range[1], Math.max(seatCount, viewSeats)); i++) drawn.push(i);

  return (
    <section ref={section} className="feast" aria-label={t("christmas.feast.title")}>
      <div className="feast__bar">
        <p className="feast__count">
          <span className="feast__count-n">{num(total)}</span> {t("christmas.feast.count")}
          {seatCount > 0 && <span className="feast__count-seats"> · {t("christmas.feast.seatsCount", { n: num(seatCount) })}</span>}
        </p>
        <div className="feast__moves">
          <button type="button" className="feast__move" onClick={toStart} aria-label={t("christmas.feast.start")}><ChevronsLeft className="h-4 w-4" /><span className="feast__move-label">{t("christmas.feast.start")}</span></button>
          <button type="button" className="feast__move" onClick={toNewest} disabled={!seatCount} aria-label={t("christmas.feast.newest")}><span className="feast__move-label">{t("christmas.feast.newest")}</span><ChevronsRight className="h-4 w-4" /></button>
        </div>
      </div>

      <div className="feast__body">
        {/* Your place, always in view while the table scrolls beside it */}
        <aside className="feast__place">
          <h3 className="feast__place-title"><Star className="h-4 w-4" />{t("christmas.feast.yours")}</h3>
          {signedIn ? (
            <>
              <div className="feast__place-dishes">
                {RECIPES.map((id) => (
                  <span key={id} className={`feast__place-dish ${(baked?.[id] ?? 0) > 0 ? "" : "feast__place-dish--none"}`} title={t(`christmas.hearth.treat.${id}`)}>
                    <TreatIcon id={id} className="feast__place-icon" />
                    <span className="feast__place-n">×{baked?.[id] ?? 0}</span>
                  </span>
                ))}
              </div>
              <p className="feast__place-line">
                {myCount > 0 ? t("christmas.feast.yoursCount", { n: myCount }) : t("christmas.feast.yoursNone")}
              </p>
              {mySeat !== null ? (
                <button type="button" className="christmas-button feast__find" onClick={findMine}>
                  <Search className="h-4 w-4" />{t("christmas.feast.findMine")}
                </button>
              ) : myCount > 0 ? (
                <p className="feast__place-soon">{t("christmas.feast.soon")}</p>
              ) : (
                <button type="button" className="christmas-page-hero__hearth feast__find" onClick={onHearth}>{t("christmas.hearth.goTo")}</button>
              )}
            </>
          ) : (
            <>
              <p className="feast__place-line">{t("christmas.feast.signIn")}</p>
              <button type="button" className="christmas-button feast__find" onClick={() => requireAuth("bake at The Golden Hearth")}>{t("christmas.hearth.signInButton")}</button>
            </>
          )}
        </aside>

        <div className="feast__table">
          <div
            ref={scroller}
            className="feast__scroller"
            style={{ ["--k" as string]: k }}
            tabIndex={0}
            role="region"
            aria-label={t("christmas.feast.tableLabel", { n: num(seatCount) })}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={onKeyDown}
          >
            <div className="feast__room" style={{ width: stripW, height: H, ["--seat" as string]: `${W}px` }}>
              {drawn.map((i) => {
                const page = pages.get(Math.floor(i / SEAT_PAGE));
                const seat = page ? page.seats[i - page.from] : undefined;
                return (
                  <SeatView
                    key={i}
                    index={i}
                    left={i * W}
                    k={k}
                    seat={seat}
                    recipes={recipes}
                    mine={i === mySeat}
                    glow={i === glow}
                  />
                );
              })}
            </div>
          </div>
          {summary && seatCount === 0 && (
            <div className="feast__empty">
              <p>{t("christmas.feast.empty")}</p>
              <button type="button" className="christmas-button" onClick={onHearth}>{t("christmas.hearth.goTo")}</button>
            </div>
          )}
          {failed && !summary && (
            <div className="feast__empty" role="alert">
              <p>{t("christmas.feast.loadFailed")}</p>
              <button type="button" className="christmas-button" onClick={() => void loadSummary()}>{t("action.retry")}</button>
            </div>
          )}
          {/* A phone has no mouse wheel or arrow keys: say what a finger does. */}
          <p className="feast__hint" style={{ bottom: H + 10 }}>{t(touch ? "christmas.feast.hintTouch" : "christmas.feast.hint")}</p>
        </div>
      </div>
    </section>
  );
}

/**
 * One seat: its stretch of wall, lights, garland and table (each seat paints its own,
 * so only seats near the screen are ever painted), the wall decoration to its left,
 * the mushie, the treats on the table, and the name tag.
 */
const SeatView = memo(function SeatView({ index, left, k, seat, recipes, mine, glow }: {
  index: number; left: number; k: number; seat: { name: string | null; counts: number[] } | undefined;
  recipes: readonly RecipeId[]; mine: boolean; glow: boolean;
}) {
  const { t } = useTranslation("common");
  const s = (n: number) => n * k;
  const dishes = seat ? seatDishes(seat, recipes) : [];
  const slots = dishSlots(Math.min(6, dishes.length));
  const pose = seat ? seatPose(index) : null;
  const name = seat ? seat.name ?? t("christmas.feast.someone") : "";
  const count = dishes.reduce((a, d) => a + d.n, 0);
  // The wall: in the gap to the left of each seat (between two mushies, so no head covers it),
  // a window or a wreath in turn. The pine garland along the top is one piece for the whole room.
  const wall = index % 2 === 0 ? "window" : "wreath";
  return (
    <div className={`feast-seat ${mine ? "feast-seat--mine" : ""} ${glow ? "feast-seat--glow" : ""}`} style={{ left, width: s(BASE_W), height: s(BASE_H) }}>
      <div className="feast-seat__room" aria-hidden />
      <div className="feast-seat__garland" aria-hidden />
      <div className="feast-seat__cloth" aria-hidden />
      <div className="feast-seat__skirt" aria-hidden />
      <WallDecor kind={wall} />
      {index % 2 === 1 && <Candle />}
      {mine && <span className="feast-seat__you">{t("christmas.feast.you")}</span>}
      {pose && (
        <img
          src={pose.src}
          alt=""
          aria-hidden
          className={`feast-seat__mushie ${pose.flip ? "feast-seat__mushie--flip" : ""}`}
          style={{ left: s(55), top: s(92), width: s(190) }}
          decoding="async"
          draggable={false}
        />
      )}
      {dishes.slice(0, slots.length).map((d, j) => {
        const sl = slots[j]!;
        return (
          <span key={d.id} className="feast-seat__dish" style={{ left: s(sl.x - sl.size / 2), top: s(sl.y - sl.size / 2), width: s(sl.size), height: s(sl.size) }}>
            <img src={TREAT_PLATE_IMG[d.id]} alt="" aria-hidden className="feast-seat__plate" decoding="async" draggable={false} />
          </span>
        );
      })}
      {/* The counts sit above every plate, so a front-row plate never hides a back-row count. */}
      {dishes.slice(0, slots.length).map((d, j) => {
        const sl = slots[j]!;
        return d.n > 1 ? (
          <span key={`n-${d.id}`} className="feast-seat__n" style={{ left: s(sl.x + sl.size * 0.18), top: s(sl.y + sl.size * 0.08) }}>×{d.n}</span>
        ) : null;
      })}
      {seat && (
        <span className="feast-seat__tag" style={{ top: s(418) }} title={`${name} · ${count}`}>
          <span className="feast-seat__initial" aria-hidden>{(seat.name ?? "?").trim().charAt(0).toUpperCase() || "?"}</span>
          <span className="feast-seat__name">{name}</span>
          <span className="feast-seat__count">{count}</span>
        </span>
      )}
    </div>
  );
});

/** On the wall between two seats: a painted window (snowy night, red curtains) or a painted wreath, in turn (Atelier, cut out). */
function WallDecor({ kind }: { kind: "window" | "wreath" }) {
  return (
    <img
      src={kind === "window" ? "/christmas/feast-window.webp" : "/christmas/feast-wreath.webp"}
      alt=""
      aria-hidden
      className={`feast-seat__wall feast-seat__wall--${kind}`}
      decoding="async"
      draggable={false}
    />
  );
}

/** A candle on the table between two seats (a still, soft glow). */
function Candle() {
  return (
    <svg viewBox="0 0 40 110" className="feast-seat__candle" aria-hidden>
      <ellipse cx="20" cy="24" rx="16" ry="20" fill="#FFD98A" opacity="0.22" />
      <path d="M20 8 C26 18 25 28 20 32 C15 28 14 18 20 8 Z" fill="#FFC85A" />
      <path d="M20 16 C23 22 22 28 20 30 C18 28 17 22 20 16 Z" fill="#FFF3C8" />
      <rect x="14" y="32" width="12" height="54" rx="2" fill="#F4ECDD" />
      <rect x="14" y="32" width="5" height="54" fill="#FFFFFF" opacity="0.5" />
      <ellipse cx="20" cy="92" rx="16" ry="6" fill="#D9B26A" />
      <rect x="6" y="86" width="28" height="6" rx="3" fill="#B98A3A" />
    </svg>
  );
}
