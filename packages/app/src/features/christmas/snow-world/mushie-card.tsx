import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Bed, Coffee, Flame, Footprints, MousePointer2, Music, PartyPopper, Snowflake, Sparkles, Star, Target, TreePine, Volleyball, X, type LucideIcon } from "lucide-react";
import { ORDERS, type Order } from "./world";
import { village } from "./village";
import "./mushie-card.css";

const ICON: Record<Order, LucideIcon> = {
  campfire: Flame, build: Snowflake, snowballs: Target, catch: Volleyball, tag: Footprints, follow: MousePointer2, tree: TreePine, dance: PartyPopper,
  sing: Music, sleep: Bed, angel: Sparkles, cocoa: Coffee, stars: Star,
};
/** Its picture on the card: the pose it greets you with. */
const PORTRAIT: Record<string, string> = {
  Maple: "cheer", Pip: "laugh", Clove: "wave", Dozy: "stretch", Pepper: "windup", Sprout: "sneak", Bramble: "pat", Holly: "wave", Juniper: "dance_a",
};

/**
 * A Mushie's card, opened by clicking it in the village behind the page (Jack, Dec 4): its name, its
 * personality and what it loves, and things you can ask it to do. The Mushie stands facing you while the
 * card is open; an order sends it off to do it.
 */
export function MushieCard({ id, onClose }: { id: number; onClose: () => void }) {
  const { t } = useTranslation("common");
  const world = village.world;
  const a = world?.agents[id];
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [, refresh] = useState(0);
  // why an action is greyed out, shown under them when it is tapped or hovered
  const [why, setWhy] = useState<Order | null>(null);

  const close = useCallback((ordered: boolean) => {
    if (!ordered && a && world) world.letGo(a);
    onClose();
  }, [a, world, onClose]);

  // next to the Mushie: above its head, or below its feet if there is no room above
  useLayoutEffect(() => {
    const r = village.rectOf?.(id), el = ref.current;
    if (!r || !el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    const left = Math.min(window.innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2));
    const top = r.top - h - 10 >= 8 ? r.top - h - 10 : Math.min(window.innerHeight - h - 8, r.bottom + 10);
    setPos({ left, top });
  }, [id]);
  // what it can do changes as the village goes on (a seat by the fire frees up, a house empties)
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!village.world || !a || a.home) close(true);
      else refresh((n) => n + 1);
    }, 700);
    return () => window.clearInterval(timer);
  }, [a, close]);
  useEffect(() => { ref.current?.querySelector<HTMLButtonElement>(".mushie-card__do:not([aria-disabled=true])")?.focus({ preventScroll: true }); }, [id]);
  // Esc or a click anywhere else closes it
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(false); };
    const down = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(false); };
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", down, true);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("pointerdown", down, true); };
  }, [close]);

  if (!world || !a) return null;
  const name = a.p.name;
  const who = name as "Maple" | "Pip" | "Clove" | "Dozy" | "Pepper" | "Sprout" | "Bramble" | "Holly" | "Juniper";
  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={name}
      className="mushie-card"
      style={pos ? { left: pos.left, top: pos.top } : { left: 0, top: 0, visibility: "hidden" }}
    >
      <button type="button" className="mushie-card__x" aria-label={t("christmas.village.close")} onClick={() => close(false)}>
        <X className="h-4 w-4" />
      </button>
      <div className="mushie-card__head">
        <img src={`/christmas/npc/${PORTRAIT[name] ?? "look"}.webp`} alt="" className="mushie-card__pic" draggable={false} />
        <div className="mushie-card__who">
          <p className="mushie-card__name">{name}</p>
          <p className="mushie-card__trait">{t(`christmas.village.who.${who}.trait`)}</p>
          <p className="mushie-card__likes">{t("christmas.village.loves", { what: t(`christmas.village.who.${who}.likes`) })}</p>
        </div>
      </div>
      {!village.still && (
        <div className="mushie-card__orders" role="group" aria-label={t("christmas.village.ask", { name })}>
          {ORDERS.map((o) => {
            const Icon = ICON[o];
            const ok = world.canOrder(a, o);
            return (
              <button
                key={o}
                type="button"
                className="mushie-card__do"
                aria-disabled={!ok || undefined}
                onPointerEnter={() => setWhy(ok ? null : o)}
                onClick={() => { if (!ok) { setWhy(o); return; } if (world.order(a, o)) close(true); }}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{t(`christmas.village.do.${o}`)}</span>
              </button>
            );
          })}
        </div>
      )}
      {!village.still && why && !world.canOrder(a, why) && (
        <p className="mushie-card__why" role="status">{t(`christmas.village.whyNot.${why}`, { defaultValue: t("christmas.village.notNow") })}</p>
      )}
    </div>,
    document.body,
  );
}
