import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { ArrowUp, Flag, Languages, Loader2, PenLine, Pencil, Trash2 } from "lucide-react";
import { useAuthGuard } from "@/hooks/use-auth-guard";
import { useUserProfileStore } from "@/stores/user-profile";
import { MushroomIcon } from "@/lib/plan-theme";
import { feedback } from "@/lib/feedback";
import { CareHotlinesDialog, useCareHotlines } from "@/features/chat/care-hotlines-dialog";
import { Snow } from "./christmas-snow";
import { ORNAMENTS, ornamentImage, useWishStore, type MyWish, type TreeWish, type WishTreeState } from "./wish-store";
import "./wish-tree.css";

/**
 * The Christmas tree: one tree for the whole site, as tall as there are wishes. Every ornament on it is somebody's
 * wish or blessing, and it stays an ornament: its words show only when you press it (Jason, Dec 19: other people's
 * wishes are something you go and open, not a wall of notes; the paper tags that hung here before hid the tree and
 * looked machine-made). Your own hangs under the star, a little larger and lit.
 *
 * (Jason, Dec 20, later: everybody's words are seen without pressing anything, and writing one is a little place of
 * its own, not something laid over the tree. Then: a ball with a card under it, in rows, read as a notice board.)
 * So a wish is one gift tag tied to the tree by a red thread, as on a real wishing tree: notched corners, a hole,
 * a few paper colours, its ornament as a little sticker in the corner, the start of the words and who wrote them;
 * few to a row, staggered and tilted, so the tree and its lights show between them (pressed, it opens whole). Writing starts
 * from a button at the foot of the screen and opens a small night of its own, a star over a ruled slip, signed or
 * not; hung, the slip rolls up and flies off, and it is there under the star. It always hangs: wishes are read afterwards on the server, and one that is not let through is simply
 * never shown to anybody else (lib/wish-tree.ts).
 *
 * (Jason, Dec 20, opening night: real wishes came in many languages. The tree keeps them as written, the reader's own
 * language and the others taking turns, and one small switch reads the others to you in yours.) The switch is there
 * only when the tree holds a translated wish; a tag read to you carries a small mark, and an opened note shows both.
 *
 * The painting is three pieces of one tree (public/christmas/wishes): the top, a body that repeats without a seam,
 * and the foot. Nothing is painted on it but lights and snow.
 */

/** Ornaments side by side in each row from the star down (the tree is narrow there), up to `wide`. */
const NARROW = [1, 2, 3];
function rowsOf(wishes: TreeWish[], wide: number): TreeWish[][] {
  const rows: TreeWish[][] = [];
  for (let i = 0, r = 0; i < wishes.length; r++) {
    const n = Math.min(wide, NARROW[r] ?? wide);
    rows.push(wishes.slice(i, i + n));
    i += n;
  }
  return rows;
}
/** The tags' papers: cream, blush, sage, kraft. */
const PAPERS = ["#F6EAD3", "#F4DCD3", "#E1E9D6", "#EBD7B5"];
/** Numbers from an id, the same every time: how an ornament hangs (how low, how far to one side, how it sways). */
function hang(id: string): CSSProperties {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h >>>= 0;
  return { "--drop": `${(h >>> 4) % 34}px`, "--dx": `${((h >>> 18) % 31) - 15}px`, "--paper": PAPERS[(h >>> 26) % PAPERS.length], "--beat": `${5 + ((h >>> 9) % 40) / 10}s`, "--late": `${-((h >>> 14) % 60) / 10}s`, "--tilt": `${((h >>> 22) % 7) - 3}deg` } as CSSProperties;
}

/** The note of the ornament that was pressed: where it opens, in the tree's own coordinates (it scrolls with the tree). */
interface Shown { id: string; x: number; y: number; w: number; up: boolean }

export function WishTree() {
  const { t, i18n } = useTranslation("common");
  const locale = i18n.language;
  const tree = useWishStore((s) => s.tree);
  const wishes = useWishStore((s) => s.wishes);
  const next = useWishStore((s) => s.next);
  const failed = useWishStore((s) => s.failed);
  const load = useWishStore((s) => s.load);
  const more = useWishStore((s) => s.more);
  const translated = useWishStore((s) => s.translated);
  const setTranslated = useWishStore((s) => s.setTranslated);
  useEffect(() => { void load(locale); }, [load, locale]);

  const scroller = useRef<HTMLDivElement>(null);
  const land = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(8);
  const [shown, setShown] = useState<Shown | null>(null);
  const [editing, setEditing] = useState(false);
  const [fresh, setFresh] = useState(false);
  const mine = tree?.mine ?? null;
  const anon = t("christmas.wish.anon");

  const press = useCallback((id: string, el: HTMLElement) => {
    setShown((now) => {
      const ground = land.current, view = scroller.current;
      if (now?.id === id || !ground || !view) return null;
      const g = ground.getBoundingClientRect(), r = el.getBoundingClientRect(), v = view.getBoundingClientRect();
      const w = Math.min(290, g.width - 24);
      // (it opens under the ornament, or over it when the foot of the screen is too near)
      const up = r.bottom + 190 > v.bottom - 84 && r.top - 190 > v.top;
      return { id, w, up, x: Math.max(12 + w / 2, Math.min(g.width - 12 - w / 2, r.left + r.width / 2 - g.left)), y: (up ? r.top : r.bottom) - g.top };
    });
  }, []);
  useLayoutEffect(() => {
    const el = scroller.current!;
    const read = () => { setWide(el.clientWidth < 620 ? 2 : el.clientWidth < 1000 ? 3 : 4); setShown(null); };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // the next stretch of tree is asked for well before its end comes into view
  useEffect(() => {
    const root = scroller.current, mark = end.current;
    if (!root || !mark || next === null || !tree) return;
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) void more(locale); }, { root, rootMargin: "1400px 0px" });
    io.observe(mark);
    return () => io.disconnect();
  }, [next, tree, more, locale, wishes.length]);

  // Rows far from the screen are neither painted nor swaying: a long tree would keep hundreds of ornaments moving.
  const near = useRef<IntersectionObserver | null>(null);
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const io = new IntersectionObserver((seen) => { for (const e of seen) { e.target.toggleAttribute("data-far", !e.isIntersecting); if (!e.isIntersecting) e.target.setAttribute("data-seen", ""); } }, { root, rootMargin: "700px 0px" });
    near.current = io;
    root.querySelectorAll(".wt-row").forEach((el) => io.observe(el));
    return () => { io.disconnect(); near.current = null; };
  }, []);
  const watch = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    near.current?.observe(el);
    return () => near.current?.unobserve(el);
  }, []);

  // a wish just hung is read on the server a moment later: one more look, for the line that offers someone to talk to
  const again = useRef(0);
  useEffect(() => () => window.clearTimeout(again.current), []);
  const hung = useCallback(() => {
    setEditing(false); setShown(null); setFresh(true);
    scroller.current?.scrollTo({ top: 0, behavior: "smooth" });
    window.clearTimeout(again.current);
    again.current = window.setTimeout(() => void load(locale), 7000);
  }, [load, locale]);

  const rows = useMemo(() => rowsOf(wishes, wide), [wishes, wide]);
  const foreign = useMemo(() => wishes.some((w) => w.tr), [wishes]);
  // The switch is a small tag tied to the star, and goes up with it. Once it is out of sight the same switch waits,
  // round, above the way back up (switched on and off straight on the element, like that one).
  const say = useRef<HTMLButtonElement>(null), dock = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const root = scroller.current, by = say.current, d = dock.current;
    if (!root || !by || !d) return;
    const io = new IntersectionObserver((seen) => { const e = seen[seen.length - 1]; if (e) d.inert = e.isIntersecting; }, { root, rootMargin: "-72px 0px 0px 0px" });
    io.observe(by);
    return () => io.disconnect();
  }, [foreign]);
  const sayLabel = t(translated ? "christmas.wish.original" : "christmas.wish.translate");
  const src = (name: string) => ({ src: `/christmas/wishes/${name}-1000.webp`, srcSet: `/christmas/wishes/${name}-1000.webp 1000w, /christmas/wishes/${name}-1530.webp 1530w`, sizes: "(max-width: 700px) 135vw, 1040px" });
  const reading: TreeWish | null = !shown ? null : mine?.id === shown.id ? mine : wishes.find((w) => w.id === shown.id) ?? null;

  return (
    <div className="wt">
      <div ref={scroller} className="wt-scroll" onClick={(e) => { if (!(e.target as HTMLElement).closest(".wt-orn, .wt-note")) setShown(null); }}>
        <div ref={land} className="wt-land">
          <div className="wt-sky" aria-hidden />
          {next === null && tree && <div className="wt-ground" aria-hidden />}
          <div className="wt-tree">
            <img {...src("top")} alt="" className="wt-top" draggable={false} />
            <i className="wt-glow" aria-hidden />
            {foreign && (
              <div className="wt-rail">
                <button ref={say} type="button" className={`wt-say ${translated ? "is-on" : ""}`} onClick={() => setTranslated(!translated)} aria-pressed={translated}>
                  <span className="wt-say__tag"><Languages aria-hidden />{sayLabel}</span>
                </button>
              </div>
            )}
            <div className="wt-body">
              <div className="wt-hang">
                <div className="wt-mine">
                  {mine && (
                    <button key={`${mine.ornament}-${fresh}`} type="button" className={`wt-orn wt-orn--mine ${fresh ? "is-fresh" : ""} ${shown?.id === mine.id ? "is-open" : ""}`} onClick={(e) => press(mine.id, e.currentTarget)} aria-label={mine.name ?? anon}>
                      <Slip text={mine.text} by={mine.name ?? anon} ornament={mine.ornament} />
                    </button>
                  )}
                </div>
                {rows.map((row, r) => (
                  <div key={row[0]!.id} ref={watch} className="wt-row" style={{ "--r": r } as CSSProperties}>
                    {row.map((w) => <Ornament key={w.id} wish={w} open={shown?.id === w.id} label={w.name ?? anon} said={translated} onPress={press} />)}
                  </div>
                ))}
                <div ref={end} className="wt-end" aria-hidden />
              </div>
            </div>
            {next === null && tree && <img {...src("foot")} alt="" className="wt-foot" loading="lazy" draggable={false} />}
          </div>
          {shown && reading && tree && (
            <Note key={shown.id} at={shown} wish={reading} own={mine?.id === reading.id} tree={tree} onClose={() => setShown(null)} onEdit={() => { setShown(null); setEditing(true); }} />
          )}
        </div>
      </div>
      <Snow count={18} />
      <ToTop scroller={scroller} />
      {foreign && (
        <button ref={dock} type="button" inert className={`wt-say-dock ${translated ? "is-on" : ""}`} onClick={() => setTranslated(!translated)} aria-pressed={translated} aria-label={sayLabel} title={sayLabel}>
          <Languages className="h-4 w-4" aria-hidden />
        </button>
      )}
      {tree ? <Bar key={editing ? "edit" : "new"} tree={tree} locale={locale} editing={editing} onHung={hung} onCancel={() => setEditing(false)} onEdit={() => { setShown(null); setEditing(true); }} /> : failed ? (
        <p className="wt-bar wt-bar--line" role="alert">{t("christmas.page.loadFailed")} <button type="button" onClick={() => void load(locale)}>{t("action.retry")}</button></p>
      ) : null}
      <CareHotlinesDialog />
    </div>
  );
}

/**
 * The way back up, once the star is well out of sight. It is always there and only switched on and off, straight on
 * the element: adding it to the page made a slow phone work out every ornament's style again, and so did drawing
 * the tree again for it.
 */
function ToTop({ scroller }: { scroller: RefObject<HTMLDivElement | null> }) {
  const { t } = useTranslation("common");
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = scroller.current, b = button.current;
    if (!el || !b) return;
    const read = () => { const far = el.scrollTop > el.clientHeight * 1.2; if (b.inert === far) b.inert = !far; };
    read();
    el.addEventListener("scroll", read, { passive: true });
    return () => el.removeEventListener("scroll", read);
  }, [scroller]);
  return (
    <button ref={button} type="button" inert className="xv-back wt-up" onClick={() => scroller.current?.scrollTo({ top: 0, behavior: "smooth" })} aria-label={t("christmas.wish.top")} title={t("christmas.wish.top")}>
      <ArrowUp className="h-5 w-5" />
    </button>
  );
}

/** Somebody's wish, as it hangs: an ornament. (memo: a tree holds hundreds, and opening one or loading more must not draw them all again.) */
const Ornament = memo(function Ornament({ wish, open, label, said, onPress }: { wish: TreeWish; open: boolean; label: string; /** Read in the reader's language, if this one has it. */ said: boolean; onPress: (id: string, el: HTMLElement) => void }) {
  return (
    <button type="button" data-id={wish.id} className={`wt-orn ${open ? "is-open" : ""}`} style={hang(wish.id)} onClick={(e) => onPress(wish.id, e.currentTarget)} aria-label={label} aria-expanded={open}>
      <Slip text={said && wish.tr ? wish.tr : wish.text} by={label} ornament={wish.ornament} said={said && !!wish.tr} />
    </button>
  );
});

/** A wish as it hangs: a gift tag on a red thread, its ornament a sticker in the corner, the start of the words and who wrote them. */
function Slip({ text, by, ornament, said }: { text: string; by: string; ornament: string; /** These words are a translation. */ said?: boolean }) {
  return (
    <span className="wt-slip" aria-hidden>
      <img className="wt-slip__charm" src={ornamentImage(ornament)} alt="" draggable={false} loading="lazy" />
      {said && <Languages className="wt-slip__said" />}
      <span className="wt-slip__text" dir="auto">{text}</span>
      <span className="wt-slip__by" dir="auto">{by}</span>
    </span>
  );
}

/** The words of the ornament that was pressed, and who hung it: a slip of paper hanging from it. */
function Note({ at, wish, own, tree, onClose, onEdit }: { at: Shown; wish: TreeWish; own: boolean; tree: WishTreeState; onClose: () => void; onEdit: () => void }) {
  const { t } = useTranslation("common");
  const remove = useWishStore((s) => s.remove);
  const [busy, setBusy] = useState(false);
  const take = (how: "report" | "hide") => { if (!busy) { setBusy(true); void remove(wish.id, how).then((ok) => { if (ok) onClose(); else setBusy(false); }); } };
  return (
    <div className={`wt-note ${at.up ? "wt-note--up" : ""}`} style={{ left: at.x, top: at.y, width: at.w }} role="group">
      <p className="wt-note__text" dir="auto">{wish.text}</p>
      {wish.tr && <p className="wt-note__tr" dir="auto"><Languages aria-hidden />{wish.tr}</p>}
      <footer className="wt-note__by">
        <span className={`wt-note__who ${wish.name ? "" : "is-anon"}`}>
          {wish.name && <Face key={wish.id} name={wish.name} image={wish.image} />}
          <span dir="auto">{wish.name ?? t("christmas.wish.anon")}</span>
        </span>
        {own ? tree.active && <button type="button" className="wt-act wt-act--text" onClick={onEdit}><Pencil className="h-3.5 w-3.5" /><span>{t("christmas.wish.change")}</span></button> : (
          <>
            {!tree.guest && <button type="button" className="wt-act" onClick={() => take("report")} disabled={busy} title={t("christmas.wish.report")} aria-label={t("christmas.wish.report")}><Flag className="h-3.5 w-3.5" /></button>}
            {tree.admin && <button type="button" className="wt-act" onClick={() => take("hide")} disabled={busy} title={t("christmas.wish.hide")} aria-label={t("christmas.wish.hide")}><Trash2 className="h-3.5 w-3.5" /></button>}
          </>
        )}
      </footer>
    </div>
  );
}

/** Who hung it: their picture, or the first letter of their name where there is none (or it will not load). */
function Face({ name, image }: { name: string; image?: string | null }) {
  const [broken, setBroken] = useState(false);
  return <span className="wt-note__face" aria-hidden>{image && !broken ? <img src={image} alt="" draggable={false} onError={() => setBroken(true)} /> : [...name][0]}</span>;
}

type Problem = "noLinks" | "empty" | "closed" | "muted" | "failed";
const ERRORS: Partial<Record<string, Problem>> = { WISH_LINK: "noLinks", WISH_EMPTY: "empty", WISH_CLOSED: "closed", MUTED: "muted" };

/**
 * Writing a wish: a button at the foot of the screen opens a slip of paper (ruled, with a red thread through its hole,
 * like the Thanksgiving notes), signed with your name or left unsigned. Hung, it rolls up and flies up the tree.
 * Gone once yours is up; "change it" on your own slip opens the paper again.
 */
function Bar({ tree, locale, editing, onHung, onCancel, onEdit }: { tree: WishTreeState; locale: string; editing: boolean; onHung: () => void; onCancel: () => void; onEdit: () => void }) {
  const { t } = useTranslation("common");
  const { isAuthenticated, requireAuth } = useAuthGuard();
  const hangWish = useWishStore((s) => s.hang);
  const myName = useUserProfileStore((s) => s.profile?.name ?? "");
  const mine: MyWish | null = tree.mine ?? null;
  const [open, setOpen] = useState(editing);
  const [text, setText] = useState(editing && mine ? mine.text : "");
  const [nameless, setNameless] = useState(editing && mine ? !mine.showName : false);
  const [busy, setBusy] = useState(false);
  const [flying, setFlying] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (open) box.current?.focus(); }, [open]);

  if (mine && !editing) {
    // (only for a wish that spoke of hurting oneself: nothing else is ever said about what the reading found)
    return mine.care ? (
      <p className="wt-bar wt-bar--line">{t("christmas.wish.care")} <button type="button" onClick={() => useCareHotlines.getState().setOpen(true)}>{t("christmas.wish.careLink")}</button></p>
    ) : tree.active ? (
      // your own tag is up by the star, a long way from most of the tree: changing it is one press from anywhere
      <button type="button" className="wt-write wt-write--change" onClick={onEdit}>
        <Pencil className="h-4 w-4" /><span>{t("christmas.wish.change")}</span>
      </button>
    ) : null;
  }
  if (!tree.active) return null;
  const close = () => { setOpen(false); if (editing) onCancel(); };
  if (!open) {
    return (
      <button type="button" className="wt-write" onClick={() => { if (!isAuthenticated) { requireAuth("hang a wish on the tree"); return; } setOpen(true); }}>
        <PenLine className="h-[18px] w-[18px]" /><span>{t("christmas.wish.write")}</span><b>+{tree.reward}</b>
      </button>
    );
  }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || flying) return;
    if ([...text.trim()].length < 2) { feedback.error(t("christmas.wish.empty")); box.current?.focus(); return; }
    setBusy(true);
    const res = await hangWish({ text, ornament: mine?.ornament ?? ORNAMENTS[Math.floor(Math.random() * ORNAMENTS.length)]!, showName: !nameless, locale });
    setBusy(false);
    if (!res.ok) { const why: Problem = ERRORS[res.code] ?? "failed"; feedback.error(t(`christmas.wish.${why}`)); return; }
    if (res.amount > 0) feedback.notice(t("christmas.wish.hungPaid", { n: res.amount }));
    // the slip rolls up and flies off up the tree; the tree then shows it hanging under the star
    setFlying(true);
    window.setTimeout(onHung, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 720);
  };
  const left = tree.max - [...text].length;
  return (
    <div className={`wt-desk ${flying ? "is-flying" : ""}`} role="dialog" aria-modal="true" aria-label={t("christmas.wish.deskTitle")}>
      <Snow count={20} />
      <span className="wt-desk__star" aria-hidden><i /></span>
      <h2 className="wt-desk__title">{t("christmas.wish.deskTitle")}</h2>
      {!mine && <p className="wt-desk__gift"><MushroomIcon className="h-4 w-4" />{t("christmas.wish.deskGift", { n: tree.reward })}</p>}
      <form className={`wt-paper ${flying ? "is-flying" : ""}`} onSubmit={(e) => void submit(e)} onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
        <i className="wt-paper__hole" aria-hidden />
        <img className="wt-paper__mushie" src="/christmas/snow/wave.webp" alt="" aria-hidden draggable={false} />
        <textarea ref={box} value={text} dir="auto" rows={4} maxLength={tree.max * 2} placeholder={t("christmas.wish.deskPlaceholder")} aria-label={t("christmas.wish.deskPlaceholder")}
          onChange={(e) => setText([...e.target.value.replace(/\n+/g, " ")].slice(0, tree.max).join(""))}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
        <div className="wt-paper__sign">
          <span className="wt-paper__name" dir="auto">— {nameless || !myName ? t("christmas.wish.anon") : myName}</span>
          {left <= 20 && <span className="wt-paper__left">{left}</span>}
        </div>
        <div className="wt-paper__foot">
          <label className="wt-paper__anon"><input type="checkbox" checked={nameless} onChange={(e) => setNameless(e.target.checked)} />{t("christmas.wish.noName")}</label>
          <button type="button" className="wt-paper__cancel" onClick={close}>{t("action.cancel")}</button>
          <button type="submit" className="christmas-button wt-paper__go" aria-disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}{mine ? t("christmas.wish.save") : t("christmas.wish.hang", { n: tree.reward })}
          </button>
        </div>
      </form>
    </div>
  );
}
