import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { BookOpen, Check, CircleHelp, Loader2, Star } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useAuthGuard } from "@/hooks/use-auth-guard";
import { feedback } from "@/lib/feedback";
import { useUserProfileStore } from "@/stores/user-profile";
import { FIND_PAGE } from "./find-spots";
import { FlameGlyph, IngredientIcon, TreatIcon } from "./hearth-art";
import { INGREDIENTS, canBake, useHearthStore, type HearthState, type Ingredient, type RecipeId } from "./hearth-store";
import "./hearth.css";

/**
 * Christmas 2026, The Golden Hearth: the kitchen inside the middle cottage. Your ingredients stand on its shelves,
 * the six treats on its table (press one to bake it), and the fire in the hearth is everybody's: every treat feeds it,
 * and its goals pay everyone who baked (collected by hidden-ingredient.tsx).
 * Everything is placed on the painting, in the pixels of its 1280 x 720 size; a phone gets two crops of it, one under the other.
 */
const X = (n: number) => `${(n / 1280) * 100}%`;
const Y = (n: number) => `${(n / 720) * 100}%`;
const box = (x: number, y: number, w: number, h: number): CSSProperties => ({ left: X(x), top: Y(y), width: X(w), height: Y(h) });
const SHELF_X = [650, 728, 806, 884];
const SHELF_Y = [207, 303];
const TREAT_X = (i: number) => 648 + i * 105;

export function Kitchen() {
  const { t } = useTranslation("common");
  const state = useHearthStore((s) => s.state);
  const load = useHearthStore((s) => s.load);
  const failed = useHearthStore((s) => s.failed);
  const accountKey = useUserProfileStore((s) => s.profile?.id ?? "guest");
  const root = useRef<HTMLDivElement>(null);
  const [tall, setTall] = useState(false);
  useLayoutEffect(() => {
    const el = root.current!;
    const read = () => setTall(el.clientWidth < 820 || el.clientWidth < el.clientHeight * 1.12);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fresh on open, and whenever the tab comes back (play in another tab gathers ingredients).
  useEffect(() => {
    void load(accountKey, true);
    // Coming back to the tab fires both focus and visibilitychange: ask the server once.
    let last = 0;
    const again = () => {
      if (document.visibilityState !== "visible") return;
      const now = performance.now();
      if (now - last < 3000) return;
      last = now;
      void load(accountKey, true);
    };
    window.addEventListener("focus", again);
    document.addEventListener("visibilitychange", again);
    return () => { window.removeEventListener("focus", again); document.removeEventListener("visibilitychange", again); };
  }, [load, accountKey]);

  const bakery = useBakery(state);
  const level = state ? state.goals.filter((g) => g.reached).length : 0;
  const fire = <Fire level={Math.max(level, state && state.siteTreats > 0 ? 1 : 0)} flare={bakery.flash?.key ?? 0} />;
  // The server knows whose cookie came with the request: trust its answer, not the browser's session.
  const mine = !!state && !state.guest;
  const shelves = state && <><Pantry state={state} mine={mine} /><Notes state={state} mine={mine} accountKey={accountKey} tall={tall} /></>;
  const hearth = state && <><Plaque state={state} mine={mine} /><Goals state={state} mine={mine} bonus={bakery.flash?.bonus ?? 0} /></>;
  const treats = state?.recipes.map((r, i) => <Treat key={r.id} i={i} id={r.id} needs={r.needs} state={state} mine={mine} bakery={bakery} loose={tall} />);
  const all = state && mine && <BakeAll state={state} bakery={bakery} />;

  return (
    <section ref={root} className={`kitchen ${tall ? "kitchen--tall" : ""}`} aria-label={t("christmas.hearth.title")}>
      {!tall ? (
        <div className="kitchen__room">
          <img src="/christmas/scene/kitchen.webp" srcSet="/christmas/scene/kitchen-small.webp 1280w, /christmas/scene/kitchen.webp 2560w" sizes="100vw" alt="" className="kitchen__painting" draggable={false} />
          {fire}{shelves}{hearth}{treats}
          {all && <div className="kitchen__all" style={{ left: X(910), top: Y(640) }}>{all}</div>}
          <Warm />
        </div>
      ) : (
        <>
          <Crop x={588} y={78} w={362} h={292}>{shelves}</Crop>
          <div className="kitchen__table">{treats}</div>
          {all && <div className="kitchen__all-loose">{all}</div>}
          <Crop x={50} y={40} w={500} h={680}>{fire}{hearth}<Warm /></Crop>
        </>
      )}
      {!state && (
        <div className="kitchen__wait">
          {failed ? (
            <div className="hearth__failed" role="alert">
              <p>{t("christmas.hearth.loadFailed")}</p>
              <button type="button" className="christmas-button" onClick={() => void load(accountKey, true)}>{t("action.retry")}</button>
            </div>
          ) : <Loader2 className="h-6 w-6 animate-spin" />}
        </div>
      )}
      {state && <HowItWorks state={state} />}
      <p className="sr-only" aria-live="polite">{bakery.said}</p>
    </section>
  );
}

/** Someone warming its paws by the fire. */
function Warm() {
  return <img src="/christmas/npc/warm.webp" alt="" className="kitchen__mushie" draggable={false} />;
}

/** A part of the painting, as wide as the phone; what is placed on the painting keeps its spot. */
function Crop({ x, y, w, h, children }: { x: number; y: number; w: number; h: number; children: ReactNode }) {
  return (
    <div className="kitchen__crop" style={{ aspectRatio: `${w} / ${h}` }}>
      <div className="kitchen__room" style={{ width: `${(1280 / w) * 100}%`, left: `${(-x / w) * 100}%`, top: `${(-y / h) * 100}%`, bottom: "auto", transform: "none" }}>
        <img src="/christmas/scene/kitchen.webp" srcSet="/christmas/scene/kitchen-small.webp 1280w, /christmas/scene/kitchen.webp 2560w" sizes={`${Math.round((1280 / w) * 100)}vw`} alt="" className="kitchen__painting" draggable={false} />
        {children}
      </div>
    </div>
  );
}

/** The fire: higher with every shared goal reached; it jumps when something is baked. */
function Fire({ level, flare }: { level: number; flare: number }) {
  if (!level) return null;
  return (
    <div className="kitchen__fire" style={box(190, 367, 220, 190)} aria-hidden>
      <span className="kitchen__glow" />
      <img key={flare} src={`/christmas/scene/flames-${Math.min(3, level)}.webp`} alt="" className={flare ? "kitchen__flames kitchen__flames--flare" : "kitchen__flames"} draggable={false} />
    </div>
  );
}

interface Flash { id: RecipeId | "all"; count: number; amount: number; bonus: number; goal: number; key: number }
interface Bakery { flash: Flash | null; busy: string | null; said: string; onBake: (id: RecipeId | "all") => Promise<void> }

function useBakery(state: HearthState | null): Bakery {
  const { t } = useTranslation("common");
  const bake = useHearthStore((s) => s.bake);
  const busy = useHearthStore((s) => s.busy);
  const [flash, setFlash] = useState<Flash | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const flashes = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const onBake = async (id: RecipeId | "all") => {
    if (!state || busy) return;
    const result = await bake(id);
    if (result.ok) {
      // the Mushies outside notice and cheer
      window.dispatchEvent(new CustomEvent("christmas:baked"));
      window.clearTimeout(timer.current);
      setFlash({ id, count: result.count, amount: result.amount, bonus: result.bonus, goal: result.goal, key: ++flashes.current });
      timer.current = window.setTimeout(() => setFlash(null), id === "all" || result.bonus || result.goal ? 4200 : 2400);
    } else if (result.code === "HEARTH_MISSING") feedback.error(t("christmas.hearth.missing"));
    else if (result.code === "HEARTH_CLOSED") feedback.error(t("christmas.hearth.closed"));
    else if (result.code !== "BUSY") feedback.error(t("christmas.hearth.failed"));
  };
  const said = !flash ? "" : flash.id === "all" ? t("christmas.hearth.bakedAll", { count: flash.count, n: flash.amount + flash.bonus + flash.goal })
    : t("christmas.hearth.bakedNow", { treat: t(`christmas.hearth.treat.${flash.id}`), n: flash.amount + flash.bonus + flash.goal });
  return { flash, busy, said, onBake };
}

/** Your ingredients, on the two shelves. */
function Pantry({ state, mine }: { state: HearthState; mine: boolean }) {
  const { t } = useTranslation("common");
  return (
    <ul className="kitchen__pantry" aria-label={t("christmas.hearth.pantry")}>
      {INGREDIENTS.map((k, i) => {
        const n = state.pantry?.[k] ?? 0;
        return (
          <li key={k} className={`kitchen__ing ${mine && n > 0 ? "" : "kitchen__ing--none"}`} style={{ left: X(SHELF_X[i % 4]!), top: Y(SHELF_Y[i < 4 ? 0 : 1]!) }} title={t(`christmas.hearth.ing.${k}`)}>
            <IngredientIcon kind={k} className="kitchen__ing-pic" />
            <span className="sr-only">{t(`christmas.hearth.ing.${k}`)}</span>
            {mine && <span className="kitchen__ing-n">{n}</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** Chalked on the wall: how to get the next ingredient, and where today's hidden ones still are. */
function Notes({ state, mine, accountKey, tall }: { state: HearthState; mine: boolean; accountKey: string; /** The phone layout: the page's round back button sits over the top left of the shelves. */ tall: boolean }) {
  const { t, i18n } = useTranslation("common");
  const { requireAuth } = useAuthGuard();
  const load = useHearthStore((s) => s.load);
  // lastDay: a deadline at midnight Eastern belongs to the day before it ("until Dec 30" means through Dec 30).
  const date = (iso: string, lastDay = false) => new Intl.DateTimeFormat(i18n.language, { month: "short", day: "numeric", timeZone: "America/New_York" }).format(new Date(new Date(iso).getTime() - (lastDay ? 1 : 0)));
  const gathered = state.today?.gathered ?? 0, full = gathered >= state.dailyCap;
  let line: ReactNode;
  if (state.phase === "before") line = t("christmas.hearth.soon", { date: date(state.startsAt) });
  else if (state.phase === "after") line = <>{t("christmas.hearth.closed")}{state.glowOpen && mine && state.goals.some((g) => g.claimable) && <> {t("christmas.hearth.closedGoals", { date: date(state.glowOpenUntil, true) })}</>}</>;
  else if (!mine) line = <>{t("christmas.hearth.signIn")} <button type="button" onClick={() => { if (requireAuth("bake at The Golden Hearth")) void load(accountKey, true); }}>{t("christmas.hearth.signInButton")}</button></>;
  else line = (
    <>
      {full ? t("christmas.hearth.todayFull", { cap: state.dailyCap }) : <>{t("christmas.hearth.today", { n: gathered, cap: state.dailyCap })} · {t("christmas.hearth.nextMin", { n: state.today?.nextIn ?? 1 })}</>}
      {!full && <> <Link to="/app">{t("christmas.page.findStory")}</Link></>}
    </>
  );
  return (
    <>
      {mine && state.active && !!state.finds?.length && (
        // On a phone the line starts right of the back button and stops before the lantern (it ran under the button in six languages).
        <p className="kitchen__note" style={{ left: X(tall ? 648 : 600), bottom: Y(720 - 138), width: X(tall ? 172 : 216) }}>
          {t("christmas.find.hiding")}{" "}
          {state.finds.map((f, i) => <span key={f.spot}>{i > 0 && ", "}<Link to={FIND_PAGE[f.spot]}>{t(`nav.${f.spot}`)}</Link></span>)}
        </p>
      )}
      <p className="kitchen__note kitchen__note--mid" style={{ left: X(606), top: Y(326), width: X(318) }}>{line}</p>
    </>
  );
}

/** Directions of the sparks that burst from a treat when it is baked. */
const SPARKS = [0, 36, 72, 108, 144, 180, 216, 252, 288, 324];

function Treat({ i, id, needs, state, mine, bakery, loose }: { i: number; id: RecipeId; needs: Partial<Record<Ingredient, number>>; state: HearthState; mine: boolean; bakery: Bakery; loose: boolean }) {
  const { t } = useTranslation("common");
  const ready = mine && canBake(state, id);
  const count = state.baked?.[id] ?? 0;
  const working = bakery.busy === `bake:${id}`;
  const shown = bakery.flash && (bakery.flash.id === id || bakery.flash.id === "all") ? bakery.flash : null;
  const name = t(`christmas.hearth.treat.${id}`);
  return (
    <button
      type="button"
      className={`kitchen__treat ${ready ? "kitchen__treat--ready" : ""} ${shown ? "kitchen__treat--baked" : ""}`}
      style={loose ? undefined : { left: X(TREAT_X(i)), top: Y(466) }}
      aria-disabled={!ready || !!bakery.busy}
      aria-label={ready ? t("christmas.hearth.bakeLabel", { treat: name }) : name}
      onClick={() => { if (bakery.busy) return; if (ready) void bakery.onBake(id); else if (mine && state.active) feedback.notice(t("christmas.hearth.missing")); }}
    >
      <span className="kitchen__treat-pic">
        <TreatIcon id={id} className="h-full w-full" />
        {count > 0 && <span className="kitchen__treat-n" title={t("christmas.hearth.bakedCount", { n: count })}>×{count}</span>}
        {shown && (
          <span key={shown.key} className="kitchen__fx" aria-hidden>
            {SPARKS.map((deg, j) => <span key={j} className="hearth__spark" style={{ "--a": `${deg}deg` } as CSSProperties} />)}
            {shown.id !== "all" && <b className="kitchen__plus">+{shown.amount}</b>}
          </span>
        )}
      </span>
      {ready && <i className="xmas-dot kitchen__dot" aria-hidden />}
      <span className="kitchen__tag">
        <b>{name}</b>
        <span className="kitchen__needs">
          {(Object.entries(needs) as [Ingredient, number][]).map(([k, n]) => (
            <span key={k} className={mine && (state.pantry?.[k] ?? 0) < n ? "kitchen__need kitchen__need--short" : "kitchen__need"} title={t(`christmas.hearth.ing.${k}`)}>
              <IngredientIcon kind={k} className="kitchen__need-pic" /><span className="sr-only">{t(`christmas.hearth.ing.${k}`)}</span>{n > 1 && <>×{n}</>}
            </span>
          ))}
        </span>
        <span className="kitchen__bake">{working ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <>{t("christmas.hearth.bake")} +{state.treatReward}</>}</span>
      </span>
    </button>
  );
}

function BakeAll({ state, bakery }: { state: HearthState; bakery: Bakery }) {
  const { t } = useTranslation("common");
  const ready = state.recipes.some((r) => canBake(state, r.id));
  const all = bakery.flash?.id === "all" ? bakery.flash : null;
  if (!ready && !all) return null;
  return (
    <button type="button" className="christmas-button" aria-disabled={!ready || !!bakery.busy} onClick={() => { if (ready && !bakery.busy) void bakery.onBake("all"); }}>
      {bakery.busy === "bake:all" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {all ? t("christmas.hearth.bakedAll", { count: all.count, n: all.amount + all.bonus + all.goal }) : t("christmas.hearth.bakeAll")}
    </button>
  );
}

const bakedBy = (state: HearthState) => (state.baked ? Object.values(state.baked).reduce((a, b) => a + b, 0) : 0);

/** Over the mantelpiece: the fire everyone feeds, how far it is, and the next goal. */
function Plaque({ state, mine }: { state: HearthState; mine: boolean }) {
  const { t, i18n } = useTranslation("common");
  const num = (n: number) => new Intl.NumberFormat(i18n.language).format(n);
  const level = state.goals.filter((g) => g.reached).length;
  // Reached goals wait for the first treat of your own: show the last one reached until there is one.
  const waiting = mine && state.active && level > 0 && bakedBy(state) === 0;
  const next = waiting ? undefined : state.goals.find((g) => !g.reached);
  const shown = waiting ? state.goals[level - 1] : next ?? state.goals[state.goals.length - 1];
  if (!shown) return null;
  return (
    <div className="kitchen__plaque" style={box(146, 60, 302, 146)}>
      <p className="kitchen__plaque-title">{t("christmas.hearth.fireTitle")}</p>
      <div className="kitchen__bar" role="progressbar" aria-valuemin={0} aria-valuemax={shown.goal} aria-valuenow={Math.min(state.siteTreats, shown.goal)} aria-label={t("christmas.hearth.fireTitle")}>
        <span style={{ transform: `scaleX(${Math.min(1, state.siteTreats / shown.goal)})` }} />
        <b>{num(state.siteTreats)} / {num(shown.goal)}</b>
      </div>
      <p className="kitchen__plaque-line">
        {!next && !waiting ? <><Check className="h-3.5 w-3.5" />{t("christmas.hearth.allDone")}</>
          : t(waiting ? "christmas.hearth.bakeOne" : "christmas.hearth.goalNeed", { reward: waiting ? level * shown.reward : shown.reward })}
      </p>
    </div>
  );
}

/** By the rug: your own next goal, and the recipe book (each of the six once). */
function Goals({ state, mine, bonus }: { state: HearthState; mine: boolean; bonus: number }) {
  const { t } = useTranslation("common");
  const yours = bakedBy(state);
  const next = state.ownGoals.find((g) => !g.claimed);
  const kinds = state.recipes.filter((r) => (state.baked?.[r.id] ?? 0) > 0).length;
  return (
    <ul className="kitchen__goals" style={{ left: X(190), top: Y(606), width: X(300) }} aria-label={t("christmas.hearth.ownTitle")}>
      {next ? <li><Star aria-hidden /><span>{t("christmas.hearth.ownGoal", { n: next.need })} {t("christmas.hearth.ownReward", { reward: next.reward })}</span>{mine && <b>{Math.min(yours, next.need)}/{next.need}</b>}</li>
        : <li className="kitchen__goal--done"><Check aria-hidden /><span>{t("christmas.hearth.ownTitle")}</span><b>{t("christmas.hearth.allDone")}</b></li>}
      <li className={state.book.claimed ? "kitchen__goal--done" : ""}>
        {state.book.claimed ? <Check aria-hidden /> : <BookOpen aria-hidden />}
        <span>{mine && state.book.claimed ? t("christmas.hearth.bookDone", { n: state.book.reward }) : t("christmas.hearth.book", { n: state.book.reward, all: state.recipes.length })}</span>
        {mine && !state.book.claimed && <b>{kinds}/{state.recipes.length}</b>}
        {bonus > 0 && <i>+{bonus}</i>}
      </li>
    </ul>
  );
}

/** The full rules, one tap away, a sentence each. */
function HowItWorks({ state }: { state: HearthState }) {
  const { t } = useTranslation("common");
  const [open, setOpen] = useState(false);
  const lines = [
    { icon: <IngredientIcon kind="flour" className="h-full w-full" />, text: t("christmas.hearth.step1", { cap: state.dailyCap, finds: state.findsPerDay }) },
    { icon: <TreatIcon id="cookies" className="h-full w-full" />, text: t("christmas.hearth.step2", { n: state.treatReward }) },
    { icon: <BookOpen className="h-4 w-4" />, text: t("christmas.hearth.bookIntro", { n: state.book.reward }) },
    { icon: <Star className="h-4 w-4" />, text: t("christmas.hearth.ownNote") },
    { icon: <FlameGlyph className="h-4 w-4" />, text: t("christmas.hearth.step3") },
  ];
  return (
    <>
      <button type="button" className="kitchen__how" onClick={() => setOpen(true)} aria-label={t("christmas.page.howTitle")} title={t("christmas.page.howTitle")}><CircleHelp className="h-5 w-5" /></button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="christmas-card hearth__how-card max-w-[440px] w-[calc(100%-1.5rem)]" overlayClassName="christmas-overlay" aria-describedby={undefined}>
          <DialogTitle className="christmas-title">{t("christmas.page.howTitle")}</DialogTitle>
          <ul className="hearth__how-list">
            {lines.map((line, i) => (
              <li key={i}><span className="hearth__how-icon" aria-hidden>{line.icon}</span><span>{line.text}</span></li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
