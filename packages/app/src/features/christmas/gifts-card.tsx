import { useEffect, useRef, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { useRouter } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { lastDay, useGiftStore } from "./gift-store";
import "./gifts.css";

/**
 * The Christmas bonus in the village (server: lib/christmas-gifts.ts): Yume packs come with mushies while the
 * village is open. One picture stands for it: the room with the tree and its presents, its name in gold, and the
 * Mushie who holds a present stepping out of the frame's corner. It lists nothing: the whole of it is a way to the
 * shop, where each pack says what comes with it. It closes on a press anywhere else. (The present that is
 * everyone's is not here: it is given in the village itself, the moment the presents are pressed;
 * christmas-page.tsx.)
 */
export function PacksCard({ style, onClose }: { style: CSSProperties; onClose: () => void }) {
  const { t, i18n } = useTranslation("common");
  const router = useRouter();
  const endsAt = useGiftStore((s) => s.gifts?.endsAt ?? null);
  const el = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const away = (e: PointerEvent) => { if (!el.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", key); };
  }, [onClose]);
  const until = lastDay(endsAt, i18n.language);
  return (
    // (the shop is the hosted edition's: a plain address, not a typed route, so this file stays in the open-source one)
    <button ref={el} type="button" className="xg-card xv-ui" style={style} onClick={() => router.history.push("/app/shop?tab=yume")}>
      <span className="xg-card__say">
        <b>{t("christmas.gifts.packsTag")}<ChevronRight aria-label={t("christmas.gifts.shop")} /></b>
        <i aria-hidden="true" />
        <span>{t("christmas.gifts.packs")}</span>
        {until && <small>{t("christmas.gifts.until", { date: until })}</small>}
      </span>
      <img src="/christmas/snow/present.webp" alt="" draggable={false} />
    </button>
  );
}
