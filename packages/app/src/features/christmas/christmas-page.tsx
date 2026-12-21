import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft, Check, CircleHelp, Flame, Gift, Package, TreePine, UtensilsCrossed } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ChristmasKeepsakeNotice, ChristmasKeepsakes } from "@/edition/slots";
import { useAuthGuard } from "@/hooks/use-auth-guard";
import { useUserProfileStore } from "@/stores/user-profile";
import { christmasTab, type ChristmasTab } from "./christmas-tabs";
import { script } from "./type";
import { makeupReady, presentReady, useChristmasStore } from "./christmas-store";
import { FeastTable } from "./feast-table";
import { FeastWalkIn, feastWalkWanted } from "./feast-walk";
import { feedback } from "@/lib/feedback";
import { MushroomIcon } from "@/lib/plan-theme";
import { noteShut, useGiftStore } from "./gift-store";
import { PacksCard } from "./gifts-card";
import { canBake, useHearthStore } from "./hearth-store";
import { Kitchen } from "./kitchen";
import { PrizeWheel } from "./prize-wheel";
import { WheelScene } from "./wheel-scene";
import { WishTree } from "./wish-tree";
import { GIFTS_CUT, PLACES, TALL, WHEEL, depthZ, scene, sceneSize, setScene, type SceneName } from "./snow-world/geometry";
import { MushieCard } from "./snow-world/mushie-card";
import { SnowWorld } from "./snow-world/snow-world";
import { village } from "./snow-world/village";
import "./christmas.css";
import "./village.css";

/**
 * Christmas 2026 (/app/christmas): the Mushies' snowy village IS the page (Jason, Dec 19: the tabs and cards
 * stood in front of a lovely picture). The big tree is where wishes hang, the two cottages are the kitchen and
 * the feast, the prize wheel is minded by a Mushie who pulls it for you, and every Mushie can be picked up and
 * put down anywhere (snow-world/carry.ts).
 * The picture stays quiet (Jason, Dec 19: a busier one lost the beauty of the first) and nothing on it is boxed
 * (a red plaque over the next thing to do looked made by a machine): only a name over each place, with no line
 * under it saying what the place is for (filler, Jason again), and the next one to go to is told by light alone:
 * its name in gold, a star hovering over it, the place glowing. The event's own name and dates are one small line.
 * All four places are on screen at once, on a phone too (a painting of its own).
 * A place opens by walking the camera up to it; ?tab= in the address keeps the open one.
 * The presents painted under the tree are a fifth, smaller thing, and stay in the painting: a press gives the one
 * that is everyone's right there (its mushies rise off the presents), then one picture leads to the shop's Yume
 * packs, which come with mushies of their own (gifts-card.tsx). They are the first thing to go to while that one is wrapped.
 */
type Place = Exclude<ChristmasTab, "village">;
const ORDER: Place[] = ["wheel", "wishes", "hearth", "feast"];

/*
 * The first time the village is opened on a device (Jason, Dec 20): the camera comes down from the night sky over a
 * dark village, the houses and the tree light up one after another, the star on the tree flares, and the names come
 * out. About four and a half seconds; a press anywhere skips it. Never with reduced motion. All of it is CSS on the
 * painting that is already there (village.css, "first visit").
 */
const INTRO_KEY = "yumina:xmas26-village-intro";
const INTRO_MS = 4600;
function introWanted(): boolean {
  if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try { return localStorage.getItem(INTRO_KEY) !== "1"; } catch { return false; }
}
function introSeen(): void { try { localStorage.setItem(INTRO_KEY, "1"); } catch { /* (private mode: it shows again next time) */ } }
/** The star on top of the tree in each painting, in % of the painting from the left and from the bottom. */
const TREE_STAR: Record<SceneName, { x: number; y: number }> = { wide: { x: 58.75, y: 57.4 }, tall: { x: 39.1, y: 52.2 } };
const THING_PLACE: Record<string, Place> = { tree: "wishes", wheel: "wheel", hearth: "hearth", feast: "feast" };
const WALK_MS = 620;

/** The pointer over the village's open snow: a small snowball (a click throws one there). */
const SNOWBALL_CURSOR = `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24'><defs><radialGradient id='g' cx='38%' cy='32%' r='70%'><stop offset='0' stop-color='#fff'/><stop offset='0.6' stop-color='#e6eef9'/><stop offset='1' stop-color='#b7c6de'/></radialGradient></defs><circle cx='12' cy='12' r='9' fill='url(#g)' stroke='#5b6c94' stroke-width='1.2'/></svg>")}") 12 12, crosshair`;

const lessMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function ChristmasEventPage() {
  const { t, i18n } = useTranslation("common");
  const load = useChristmasStore((s) => s.load);
  const loadHearth = useHearthStore((s) => s.load);
  const accountKey = useUserProfileStore((s) => s.profile?.id ?? "guest");
  const navigate = useNavigate();
  const tab = christmasTab((useSearch({ strict: false }) as { tab?: unknown }).tab);
  // Fresh numbers every time the page opens (the day may have turned over).
  useEffect(() => { void load(accountKey, true); void loadHearth(accountKey, true); }, [load, loadHearth, accountKey]);

  // The place on screen, a moment behind the address: the camera walks up to it first.
  const [shown, setShown] = useState<ChristmasTab>(tab);
  const place = tab === "village" ? null : tab;
  useEffect(() => {
    if (tab === shown) return;
    const id = window.setTimeout(() => setShown(tab), tab === "village" || shown !== "village" || lessMotion() ? 0 : WALK_MS - 140);
    return () => window.clearTimeout(id);
  }, [tab, shown]);
  // The site's top bar floats over this page (village.css): how tall it is, for what must start under it.
  const page = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = page.current, bar = document.querySelector<HTMLElement>(".topbar-shell");
    if (!el || !bar) return;
    const read = () => el.style.setProperty("--xv-bar", `${bar.offsetHeight}px`);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(bar);
    return () => ro.disconnect();
  }, []);
  // the walk in to the Feast Table plays once, over everything
  const [walk, setWalk] = useState(() => tab === "feast" && feastWalkWanted());
  const go = useCallback((next: ChristmasTab) => {
    if (next === "feast") setWalk(feastWalkWanted());
    void navigate({ to: "/app/christmas", search: next === "village" ? {} : { tab: next } });
  }, [navigate]);
  useEffect(() => {
    if (!place) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("[role=dialog][data-state=open]")) go("village"); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [place, go]);

  const full = shown !== "village" && shown !== "wheel";
  return (
    <div ref={page} className="xv xv-type" data-script={script(i18n.language)}>
      <Village place={place} full={full} onGo={go} />
      {shown !== "village" && (
        <div key={shown} className={`xv-place xv-place--${shown}`}>
          {shown === "wheel" ? <WheelScene /> : shown === "wishes" ? <WishTree /> : shown === "hearth" ? <Kitchen /> : <FeastTable onHearth={() => go("hearth")} />}
          <button type="button" className="xv-back" onClick={() => go("village")} aria-label={t("christmas.page.back")} title={t("christmas.page.back")}>
            <ArrowLeft className="h-5 w-5" />
          </button>
        </div>
      )}
      {walk && tab === "feast" && <FeastWalkIn onDone={() => setWalk(false)} />}
    </div>
  );
}

/**
 * How the painting sits in the page: standing on the bottom edge, the wide one or, on a tall screen, the tall one.
 * All four places always show. What the screen has no room for is snow and pines at the left, or sky at the top;
 * a screen taller than the painting gets more night sky above it.
 */
const SHOWN = 0.765; // of the wide painting's width: from the street lamp to the last cottage
function layout(W: number, H: number) {
  const name: SceneName = W / H <= 0.8 ? "tall" : "wide", { w: pw, h: ph } = sceneSize(name), r = pw / ph;
  const w = name === "tall" ? Math.max(W, H * r) : Math.max(W, Math.min(H * r, W / SHOWN)), h = w / r;
  const left = name === "tall" ? (W - w) / 2 : -(w - W) * 0.88;
  // (a very wide screen gives up a little snow as well as sky: the moon stays in)
  return { name, w, h, left, bottom: h > H ? (H - h) * 0.35 * (name === "wide" ? 1 : 0.6) : 0, short: h < H - 1 };
}

/** The little four-pointed star of the headings. */
/** The same four-pointed star, bare: a glint on the presents under the tree. */
const Star = () => <svg viewBox="-10 -10 20 20" className="xv-star" aria-hidden><path d="M0-10C1-2 2-1 10 0C2 1 1 2 0 10C-1 2-2 1-10 0C-2-1-1-2 0-10Z" /></svg>;

function Village({ place, full, onGo }: { place: Place | null; full: boolean; onGo: (tab: ChristmasTab) => void }) {
  // The site's rail steps away in the village (app-shell), so this is the way back out: to the front page.
  const leaveTo = useNavigate();
  const { t, i18n } = useTranslation("common");
  const { isAuthenticated, requireAuth } = useAuthGuard();
  const state = useChristmasStore((s) => s.state);
  const failed = useChristmasStore((s) => s.failed);
  const load = useChristmasStore((s) => s.load);
  const hearth = useHearthStore((s) => s.state);
  const root = useRef<HTMLDivElement>(null);
  const cam = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ W: number; H: number } | null>(null);
  const [hot, setHot] = useState<Place | "gifts" | null>(null);
  const [mushie, setMushie] = useState(-1);
  const [rules, setRules] = useState(false);
  // the presents painted under the tree open a card of their own while they have something in them;
  // at any other time they are part of the tree, as they are in the painting
  const giftsActive = useGiftStore((s) => !!s.gifts?.active);
  const freeOpened = useGiftStore((s) => !!s.gifts?.free.opened);
  // what has been taken in the village so far: when it changes, the keepsakes are looked at again
  const progress = [
    state?.presents.filter((p) => p.status === "opened").length ?? 0, state?.wished ? 1 : 0, freeOpened ? 1 : 0,
    Object.values(hearth?.baked ?? {}).reduce((a, b) => a + b, 0), hearth?.book.claimed ? 1 : 0, hearth?.today?.found ?? 0,
  ].join(".");
  const freeWrapped = useGiftStore((s) => !!s.gifts?.active && !s.gifts.free.opened);
  // (the Yume packs that still have their gift; none where there is no shop)
  const packsOn = useGiftStore((s) => !!s.gifts?.active && s.gifts.gifts.some((g) => !g.opened));
  const packsEver = useGiftStore((s) => !!s.gifts?.active && s.gifts.gifts.length > 0);
  // The presents are something to press while the free one is wrapped. The 圣诞好礼 card that leads to the shop shows
  // once, as the free present's mushies land; after that the presents are only painting (Jason, Dec 20).
  const giftsOn = freeWrapped;
  const freeMushies = useGiftStore((s) => s.gifts?.free.mushies ?? 0);
  const [gifts, setGifts] = useState(false);
  // a press on them: the present that is everyone's is taken at once (signed in), and their card opens to show it
  const got = useGiftStore((s) => s.got);
  // (the press that closes the note by landing outside it is not also a press that opens it again)
  const closeGifts = useCallback(() => { noteShut(); setGifts(false); }, []);
  // A press on the presents. The one that is everyone's is given right there: the presents flash, its mushies rise
  // off them and the Mushies by the tree cheer; the card that leads to the shop's Yume packs follows. After that the
  // presents only show that card.
  const openGifts = () => {
    setHot(null);
    if (!isAuthenticated) { requireAuth("open the Christmas presents"); return; }
    if (freeWrapped) {
      void useGiftStore.getState().openFree().then((how) => {
        if (how === "opened") village.world?.poke("gifts");
        else if (how === "already") setGifts(packsOn);
        else if (how === "failed") feedback.error(t("christmas.gifts.failed"));
      });
      return;
    }
  };
  const shown = () => { useGiftStore.getState().settle(); if (packsOn) setGifts(true); };
  useEffect(() => { void useGiftStore.getState().load(); }, [isAuthenticated]);
  // (left before the mushies finished rising: they are not shown again on the way back)
  useEffect(() => () => useGiftStore.getState().settle(), []);
  // (while the free one is wrapped the pile is drawn larger and lit: all of what is lit is the presents, and the red dot on them)
  const thingAt = (x: number, y: number) => {
    const thing = village.thing?.(x, y) ?? "";
    if (!giftsOn) return thing === "gifts" ? "tree" : thing;
    // (looked up on the page, not through a ref: this is asked from the names' own click handlers too)
    const r = document.querySelector(".xv-cut--gifts")?.getBoundingClientRect();
    return r && x > r.left - 8 && x < r.right + 14 && y > r.top - 12 && y < r.bottom + 6 ? "gifts" : thing;
  };
  const L = box ? layout(box.W, box.H) : null;
  // (before the Mushies' world is made: it and everything below read the painting in use)
  if (L && L.name !== scene) setScene(L.name);
  // The first visit's lighting up: it waits for the painting (held dark until then), then plays once.
  const [intro, setIntro] = useState<"wait" | "play" | null>(() => (!place && introWanted() ? "wait" : null));
  const endIntro = useCallback(() => { introSeen(); setIntro(null); }, []);
  const painted = L?.name ?? null;
  useEffect(() => {
    if (intro === "play") { const id = setTimeout(endIntro, INTRO_MS); return () => clearTimeout(id); }
    if (intro !== "wait" || !painted) return;
    // (decoded, not only loaded: a big picture still being decoded shows nothing for a moment; after 3 s it goes anyway)
    let done = false;
    const go = () => { if (!done) { done = true; setIntro("play"); } };
    const img = root.current?.querySelector<HTMLImageElement>(".xv-painting");
    const decode = () => { void img?.decode().then(go, go); };
    if (img?.complete && img.naturalWidth) decode(); else img?.addEventListener("load", decode, { once: true });
    const id = setTimeout(go, 3000);
    return () => { done = true; clearTimeout(id); img?.removeEventListener("load", decode); };
  }, [intro, painted, endIntro]);

  useLayoutEffect(() => {
    const el = root.current!;
    const read = () => setBox((b) => (b?.W === el.clientWidth && b.H === el.clientHeight ? b : { W: el.clientWidth, H: el.clientHeight }));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const place_ = useRef<Place | null>(place);
  // ── the camera walks up to a place, and back ──
  useLayoutEffect(() => {
    const el = cam.current;
    if (!el || !box) return;
    const s = layout(box.W, box.H);
    const first = place_.current === place;
    if (place) {
      const p = PLACES[place], X = s.left + (p.look.x / 100) * s.w, Y = box.H - s.bottom - (p.look.y / 100) * s.h;
      el.style.transformOrigin = "0 0";
      el.style.transitionDuration = first || lessMotion() ? "0ms" : `${WALK_MS}ms`;
      // the place comes to the middle of the screen (as far as the painting reaches)
      const z = p.zoom, l = s.left;
      const tx = Math.max(box.W - (l + s.w) * z, Math.min(-l * z, box.W / 2 - X * z)), ty = Math.max(box.H * (1 - z), box.H * 0.5 - Y * z);
      el.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`;
    } else {
      el.style.transitionDuration = lessMotion() ? "0ms" : `${WALK_MS}ms`;
      el.style.transform = "translate(0px, 0px) scale(1)";
    }
    place_.current = place;
  }, [place, box]);

  // ── picking Mushies up, clicking things ──
  const hand = useRef<{ id: number; pointer: number; x0: number; y0: number; x: number; y: number; moved: boolean; carrying: number; tag: boolean } | null>(null);
  const frame = useRef(0);
  const [carrying, setCarrying] = useState(false);
  const openPlace = useCallback((p: Place) => {
    setHot(null);
    if (p === "wishes") village.world?.poke("tree");
    if (p === "feast") village.world?.poke("door0");
    onGo(p);
  }, [onGo]);

  // while you hold one it is told every frame where your hand is
  const carryLoop = useCallback(() => {
    const step = () => {
      const h = hand.current, w = village.world;
      if (!h || h.carrying < 0 || !w) return;
      const at = village.at?.(h.x, h.y);
      if (at) w.carry(w.agents[h.carrying]!, at.x, at.y);
      frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, []);
  const letGo = useCallback(() => {
    const h = hand.current;
    cancelAnimationFrame(frame.current);
    hand.current = null;
    if (h && h.carrying >= 0) { const w = village.world; if (w) w.release(w.agents[h.carrying]!); }
    setCarrying(false);
  }, []);
  useEffect(() => () => { letGo(); village.tag = -1; }, [letGo]);

  const onUi = (e: { target: EventTarget | null }) => !!(e.target as HTMLElement).closest("button, a, [role=dialog], .xv-ui");
  const onDown = (e: React.PointerEvent) => {
    if (place || e.button !== 0 || hand.current) return;
    // (a Mushie behind a name tag can still be picked up from there; a plain click is the tag's)
    const tag = !!(e.target as HTMLElement).closest(".xv-tag");
    if (onUi(e) && !tag) return;
    hand.current = { id: village.still ? -1 : village.hit?.(e.clientX, e.clientY) ?? -1, pointer: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false, carrying: -1, tag };
  };
  const onMove = (e: React.PointerEvent) => {
    const h = hand.current;
    if (h && h.pointer === e.pointerId) {
      h.x = e.clientX; h.y = e.clientY;
      if (!h.moved && Math.hypot(h.x - h.x0, h.y - h.y0) > 6) {
        h.moved = true;
        root.current?.setPointerCapture(e.pointerId);
        const w = village.world, at = village.at?.(h.x, h.y);
        if (h.id >= 0 && w && at && w.grab(w.agents[h.id]!, at.x, at.y)) {
          h.carrying = h.id; village.tag = -1; setMushie(-1); setCarrying(true); setHot(null);
          carryLoop();
        }
      }
      return;
    }
    if (e.pointerType !== "mouse" || place) return;
    const free = !onUi(e);
    const id = free && village.hit ? village.hit(e.clientX, e.clientY) : -1;
    if (mushie < 0) {
      // a Mushie standing about looks up at you as the pointer comes over it
      if (id >= 0 && id !== village.tag && village.world && !village.still) village.world.notice(village.world.agents[id]!);
      village.tag = id;
    }
    const thing = free && id < 0 ? thingAt(e.clientX, e.clientY) : "";
    const tag = (e.target as HTMLElement).closest<HTMLElement>(".xv-tag")?.dataset.place as Place | "gifts" | undefined;
    setHot(tag ?? (id >= 0 && village.world?.agents[id]?.host ? "wheel" : thing === "gifts" ? "gifts" : THING_PLACE[thing] ?? null));
    // over the open snow the pointer is a little snowball: a click throws one there
    const snow = free && id < 0 && !thing && !village.still && village.snowAt?.(e.clientX, e.clientY);
    // a Mushie asked to follow you goes where your pointer is over the snow
    if (snow && village.world) village.world.pointerAt = { x: snow.x, y: snow.y, t: village.world.t };
    if (root.current) root.current.style.cursor = id >= 0 ? (village.still ? "pointer" : "grab") : thing && (thing === "gifts" || !(village.still && !THING_PLACE[thing])) ? "pointer" : snow ? SNOWBALL_CURSOR : "";
  };
  const onUp = (e: React.PointerEvent) => {
    const h = hand.current;
    if (!h || h.pointer !== e.pointerId) return;
    if (h.carrying >= 0) { letGo(); return; }
    hand.current = null;
    if (h.moved) return;
    if (!h.tag) press(h.x, h.y, h.id);
  };
  const press = (x: number, y: number, held: number) => {
    const w = village.world;
    if (!w) return;
    // (the presents are a small pile with Mushies walking past it: a tap on them is theirs, whoever stands in front;
    // a Mushie there is still picked up by dragging it)
    if (thingAt(x, y) === "gifts") { openGifts(); return; }
    const id = held >= 0 ? held : village.hit?.(x, y) ?? -1;
    if (id < 0) {
      const thing = thingAt(x, y);
      if (thing) {
        if (thing === "gifts") openGifts();
        else if (THING_PLACE[thing]) openPlace(THING_PLACE[thing]);
        else if (village.still) return;
        else w.poke(thing);
        return;
      }
      // the open snow: you throw a snowball there
      const spot = !village.still && village.snowAt?.(x, y);
      if (spot) w.throwAt(spot.x, spot.y);
      return;
    }
    if (w.agents[id]!.host) { openPlace("wheel"); return; }
    if (!village.still && !w.listen(w.agents[id]!)) return;
    village.tag = id;
    setMushie(id);
  };
  const closeMushie = useCallback(() => { village.tag = -1; setMushie(-1); }, []);

  // ── what waits for you ──
  const member = isAuthenticated && !!state && !state.guest;
  const spinReady = member && (presentReady(state) || makeupReady(state));
  const bakes = isAuthenticated && hearth && !hearth.guest && hearth.active ? hearth.recipes.filter((r) => canBake(hearth, r.id)).length : 0;
  useEffect(() => {
    if (village.world) village.world.hostCalls = spinReady;
    const id = window.setInterval(() => { if (village.world) village.world.hostCalls = spinReady; }, 1000);
    return () => window.clearInterval(id);
  }, [spinReady]);
  // the places whose one thing for today is done: a small tick under the name
  const open = !!state?.active;
  const done: Record<Place, boolean> = { wheel: open && member && !spinReady && !!state.played, wishes: open && !!state.wished, hearth: false, feast: false };
  // the one place to go to next (signing in and finding a story are offered inside the wheel's close-up)
  // (the present under the tree comes first: one press and it is yours. Then what can be had right now, the spin or
  //  the wish, which needs no turn played; only after those is the wheel lit to say "play a turn first")
  const next: Place | "gifts" | null = !open ? null : member && freeWrapped ? "gifts" : !member || spinReady ? "wheel" : !state.wished ? "wishes" : !state.played ? "wheel" : bakes > 0 ? "hearth" : null;
  const lit = (p: Place | "gifts") => `${hot === p ? "is-hot" : ""} ${next === p ? "is-next" : ""}`;
  // Every place with something to take right now has a small red dot at its name's top right, not only the one to go to
  // first; a treat whose ingredients are all in has one in the kitchen (Jason, Dec 21: the first night 217 of the
  // 413 who spun the wheel never took the present under the tree).
  const waits: Record<Place, boolean> = { wheel: !!spinReady, wishes: open && member && !state.wished, hearth: bakes > 0, feast: false };
  // The presents have no name: they are the gift boxes. While the one that is everyone's is wrapped they stand
  // larger and lit, with the red dot on them (not during the lighting-up: they come on once the village is lit).
  const giftsLit = giftsOn && got === null && !intro;
  const giftsBox: CSSProperties = { left: `${GIFTS_CUT[0]}%`, bottom: `${GIFTS_CUT[1]}%`, width: `${GIFTS_CUT[2] - GIFTS_CUT[0]}%`, height: `${GIFTS_CUT[3] - GIFTS_CUT[1]}%` };
  const giftsHalo = (): CSSProperties => {
    const w = GIFTS_CUT[2] - GIFTS_CUT[0], h = GIFTS_CUT[3] - GIFTS_CUT[1];
    return { left: `${GIFTS_CUT[0] - w * 0.6}%`, bottom: `${GIFTS_CUT[1] - h * 0.8}%`, width: `${w * 2.2}%`, height: `${h * 3.2}%` };
  };
  const name = (p: Place) => t(p === "wheel" ? "christmas.tabs.presents" : `christmas.tabs.${p}`);
  const range = (() => {
    const first = state?.presents[0], last = state?.presents[state.presents.length - 1];
    if (!first || !last) return "";
    const f = (iso: string) => new Intl.DateTimeFormat(i18n.language, { month: "short", day: "numeric", timeZone: "America/New_York" }).format(new Date(iso));
    return `${f(first.opensAt)} – ${f(last.opensAt)}`;
  })();
  // (--l, --r: the room to its left and right, so it stays inside the screen)
  const tagAt = (p: Place): CSSProperties => {
    const { x, y } = PLACES[p].tag, at = L ? L.left + (x / 100) * L.w : 0;
    return { left: `${x}%`, bottom: `${y}%`, "--i": ORDER.indexOf(p), "--l": `${Math.round(at - 8)}px`, "--r": `${Math.round((box?.W ?? 0) - at - 8)}px` } as CSSProperties;
  };
  const pic = L ? `/christmas/village/${L.name}` : "";
  const noteAt = (): CSSProperties => {
    const W = box?.W ?? 340, wide = W >= 700 ? 380 : Math.min(340, W - 28), x = (GIFTS_CUT[0] + GIFTS_CUT[2]) / 2;
    const at = L ? L.left + (x / 100) * L.w : 0, left = Math.max(14, Math.min(at - wide / 2, W - wide - 14));
    return { left: `${Math.round(left - (L?.left ?? 0))}px`, bottom: `calc(${GIFTS_CUT[3]}% + 10px)`, width: `${wide}px` };
  };
  const sizes = L?.name === "tall" ? [1000, 1530, 2304] : [1600, 2560, 3840];

  return (
    <div
      ref={root}
      className={`xv-village ${full ? "xv-village--away is-still" : ""} ${carrying ? "xv-village--carrying" : ""} ${place ? "xv-village--visiting" : ""} ${place === "wheel" ? "xv-village--wheel" : ""} ${intro ? `xv-village--intro-${intro}` : ""}`}
      inert={place ? true : undefined}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={letGo} onLostPointerCapture={(e) => { if (e.target === root.current && (hand.current?.carrying ?? -1) >= 0) letGo(); /* (a finger is first captured by what it touched: that one letting go means nothing) */ }}
      onPointerLeave={() => { if (!hand.current) { setHot(null); if (mushie < 0) village.tag = -1; } }}
    >
      <div ref={cam} className="xv-cam">
        <div className="xv-night" data-see-through="" />
        {L && (
          <div className={`xv-art xv-art--${L.name} ${L.short ? "xv-art--short" : ""} ${gifts ? "is-noting" : ""}`} data-see-through="" style={{ width: L.w, height: L.h, left: L.left, bottom: L.bottom }}>
            <img key={L.name} src={`${pic}-${sizes[1]}.webp`} srcSet={sizes.map((w) => `${pic}-${w}.webp ${w}w`).join(", ")} sizes={`${Math.round(L.w)}px`} alt="" className="xv-painting" decoding="async" draggable={false} data-see-through="" />
            {intro && <span className="xv-intro-night" aria-hidden />}
            {ORDER.map((p) => {
              const cut = PLACES[p].cut;
              return cut && <img key={p} src={`${pic}-${p}.webp`} alt="" aria-hidden data-p={p} className={`xv-cut ${lit(p)}`} style={{ left: `${cut[0]}%`, bottom: `${cut[1]}%`, width: `${cut[2] - cut[0]}%`, height: `${cut[3] - cut[1]}%` }} draggable={false} />;
            })}
            {giftsLit && <i className="xv-gifts-halo" aria-hidden style={giftsHalo()} />}
            {giftsOn && <img src={`${pic}-gifts.webp`} alt="" aria-hidden className={`xv-cut xv-cut--gifts ${got !== null ? "is-got" : `${giftsLit ? "is-wrapped" : ""} ${lit("gifts")}`}`} style={giftsBox} draggable={false} />}
            {giftsLit && <span className="xv-gifts-glints" aria-hidden style={giftsBox}><Star /><Star /><Star /></span>}
            <SnowWorld key={`world-${L.name}`} />
            {intro === "play" && <span className="xv-intro-star" aria-hidden style={{ left: `${TREE_STAR[L.name].x}%`, bottom: `${TREE_STAR[L.name].y}%` }} />}
            <div className={`xv-wheel ${lit("wheel")}`} style={{ left: `${WHEEL.x}%`, bottom: `${(WHEEL.y / TALL) * 100}%`, height: `${(WHEEL.h / TALL) * 100}%`, zIndex: depthZ(WHEEL.y) }}>
              <PrizeWheel slices={state?.spin?.slices ?? state?.wheel ?? [1, 1, 1, 1, 1, 1]} />
            </div>
            {ORDER.map((p) => (
              <button key={p} type="button" className={`xv-tag ${lit(p)}`} style={tagAt(p)} data-place={p} onClick={(e) => { if (thingAt(e.clientX, e.clientY) === "gifts") openGifts(); else openPlace(p); /* (a name's own room for a finger may reach over the presents: what is painted there is what was pressed) */ }}>
                {next === p && <span className="xv-beacon" aria-hidden><Star /></span>}
                <b><span>{name(p)}</span>{waits[p] && <i className="xmas-dot" aria-hidden />}</b>
                <span className="xv-rule" aria-hidden>{done[p] ? <Check className="xv-rule__done" /> : <i />}</span>
              </button>
            ))}
            {/* (the presents are pressed through the painting like everything else in it, so a Mushie standing in front
                can still be picked up. They carry no name: the lit gift boxes are the present, and the red dot on them
                says it is yours. This is their place for a keyboard, and where the dot sits: a pointer goes through it) */}
            {giftsLit && (
              <button type="button" className="xv-gifts-key" style={giftsBox} onClick={openGifts} aria-label={t("christmas.gifts.tag")}>
                {member && <i className="xmas-dot" aria-hidden />}
              </button>
            )}
            {got !== null && (
              <p className="xg-plus" role="status" aria-label={t("christmas.gifts.plus", { n: got })} style={{ left: `${(GIFTS_CUT[0] + GIFTS_CUT[2]) / 2}%`, bottom: `${GIFTS_CUT[3]}%` }} onAnimationEnd={shown}>
                <MushroomIcon /><span aria-hidden>+{got}</span>
              </p>
            )}
            {gifts && packsOn && <PacksCard style={noteAt()} onClose={closeGifts} />}
          </div>
        )}
      </div>

      {intro && <button type="button" className="xv-intro-skip" onClick={endIntro} onPointerDown={(e) => e.stopPropagation()}><span>{t("christmas.feast.walk.skip")}</span></button>}
      <div className="xv-ui xv-title">
        <button type="button" className="xv-leave" onClick={() => void leaveTo({ to: "/" })} aria-label={t("christmas.page.leave")} title={t("christmas.page.leave")}><ArrowLeft className="h-[18px] w-[18px]" /></button>
        <h1>{t("christmas.home.title")}</h1>
        {range && <span className="xv-title__dates">{range}</span>}
        <button type="button" className="xv-title__help" onClick={() => setRules(true)} aria-label={t("christmas.page.howTitle")} title={t("christmas.page.howTitle")}><CircleHelp className="h-[18px] w-[18px]" /></button>
      </div>
      {failed && !state && (
        <div className="xv-ui xv-failed" role="alert">
          <p>{t("christmas.page.loadFailed")}</p>
          <button type="button" className="christmas-button" onClick={() => void load(useUserProfileStore.getState().profile?.id ?? "guest", true)}>{t("action.retry")}</button>
        </div>
      )}
      <Dialog open={rules} onOpenChange={setRules}>
        <DialogContent className="christmas-card max-w-[460px] w-[calc(100%-1.5rem)] max-h-[90vh] overflow-y-auto" overlayClassName="christmas-overlay" aria-describedby={undefined}>
          <DialogTitle className="christmas-title">{t("christmas.page.howTitle")}</DialogTitle>
          <dl className="xv-rules">
            <dt><Gift className="h-4 w-4" />{name("wheel")}</dt><dd>{t("christmas.page.ruleWheel")}</dd>
            <dt><TreePine className="h-4 w-4" />{name("wishes")}</dt><dd>{t("christmas.wish.rule", { n: state?.wishReward ?? 50 })}</dd>
            <dt><Flame className="h-4 w-4" />{name("hearth")}</dt><dd>{t("christmas.page.ruleHearth", { n: hearth?.treatReward ?? 10 })}</dd>
            <dt><UtensilsCrossed className="h-4 w-4" />{name("feast")}</dt><dd>{t("christmas.page.ruleFeast")}</dd>
            {giftsActive && <><dt><Package className="h-4 w-4" />{t("christmas.gifts.title")}</dt><dd>{t("christmas.gifts.ruleFree", { n: freeMushies })}{packsEver && <> {t("christmas.gifts.rule")}</>}</dd></>}
            <ChristmasKeepsakes />
          </dl>
        </DialogContent>
      </Dialog>
      {mushie >= 0 && <MushieCard key={mushie} id={mushie} onClose={closeMushie} />}
      <ChristmasKeepsakeNotice progress={progress} />
    </div>
  );
}
