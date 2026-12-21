/**
 * An AI's three lines (what comes in, what it knows, what goes out) at the top of its page on a phone.
 *
 * On a wide screen they are the AI's block on the board. A phone's board has no room for the column of
 * blocks, so the AI stays a row of its tile; this is where a phone reads what the block says. The words
 * are the block's own (`aiBlockShape`), from the engine's one picture of the card (`cardMapOf`).
 */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { cardMapOf, CARD_LOREBOOK, type CardMapTranslate, type WorldDefinition } from "@yumina/engine";
import { cn } from "@/lib/utils";
import { aiBlockShape, type AiChip } from "./ai-blocks-layout";
import { mapAiOf } from "./ai-touch";

const DOT: Record<NonNullable<AiChip["kind"]>, string> = {
  lore: "bg-[oklch(0.78_0.1_300)]",
  val: "bg-[oklch(0.8_0.09_235)]",
  mem: "bg-[oklch(0.82_0.1_125)]",
  game: "bg-[oklch(0.78_0.1_20)]",
};

/** `ai:<book or key>`, the id an AI's page opens on; the card's own AI is `ai:narrator`. */
export function AiSummary({ world, pageId, onOpenModule }: { world: WorldDefinition; pageId: string; onOpenModule?: (worldbookId: string) => void }) {
  const { t } = useTranslation("editor");
  const view = useMemo(() => cardMapOf(world, t as unknown as CardMapTranslate), [world, t]);
  const key = pageId.slice(3);
  const ai = mapAiOf(view, { key, bookId: key === "narrator" ? undefined : key });
  if (!ai) return null;
  const shape = aiBlockShape(ai, {}, {
    nothingIn: String(t("blueprint.cardMap.nothingIn")),
    knowsNothing: String(t("blueprint.aiBlock.knowsNothing")),
    knowsHanded: String(t("blueprint.aiBlock.knowsHanded")),
    foldAmount: (n: number, how: string) => String(t("blueprint.cardMap.group.amount", { n, how })),
    foldTitle: String(t("blueprint.cardMap.group.title")),
  }, 10_000);
  if (!shape.parts.length) return null;
  const label = { in: t("blueprint.cardMap.in"), knows: t("blueprint.cardMap.knows"), out: t("blueprint.cardMap.out") };
  return (
    <div data-ai-summary="" className="mb-4 overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.03]">
      {shape.parts.map((part, i) => (
        <div key={part.id} data-ai-summary-part={part.id} className={cn("flex items-start gap-3 px-3 py-2.5", i > 0 && "border-t border-white/[0.05]")}>
          <span className="w-12 shrink-0 pt-1 text-[11px] font-semibold text-muted-foreground">{label[part.id]}</span>
          <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
            {part.chips.map((chip, j) => {
              // A lorebook opens on its page, as everywhere on a phone.
              const lore = chip.box?.startsWith("lore:") ? chip.box.slice(5) : undefined;
              const opens = !!onOpenModule && lore !== undefined && lore !== CARD_LOREBOOK && !chip.muted;
              const inner = (
                <>
                  {chip.kind && <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT[chip.kind])} />}
                  <span className="min-w-0 break-words">{chip.text}</span>
                  {chip.amount && <span className="shrink-0 text-muted-foreground">{chip.amount}</span>}
                </>
              );
              const cls = cn("inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-[13px] leading-snug",
                chip.muted ? "bg-white/[0.04] text-muted-foreground" : "bg-white/[0.07] text-foreground/90");
              return opens
                ? <button key={j} type="button" className={cn(cls, "active:bg-white/[0.14]")} onClick={() => onOpenModule!(lore!)}>{inner}</button>
                : <span key={j} className={cls}>{inner}</span>;
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
