/**
 * Which other lorebooks an AI is given, in its editor under Knows: one tick per lorebook on the card.
 *
 * What it knows of its own is above this (its own entries). The rest is `station.sees.lore`: the
 * card's own lore, and any scenario's. Which ones it has today, and which lorebooks there are, come
 * from the engine's picture of the card (`cardMapOf`), so this list and the board's light agree.
 */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { cardMapOf, type CardMapTranslate, type Worldbook } from "@yumina/engine";
import { useEditorStore } from "@/stores/editor";
import { toggledLore } from "./ai-touch";
import { Check, labelClass } from "./controls";

export function SharedLorebooks({ book, readOnly }: { book: Worldbook; readOnly?: boolean }) {
  const { t } = useTranslation("editor");
  const world = useEditorStore((s) => s.worldDraft);
  const updateWorldbook = useEditorStore((s) => s.updateWorldbook);
  const view = useMemo(() => cardMapOf(world, t as unknown as CardMapTranslate), [world, t]);
  const ai = view.ais.find((a) => a.id === book.id);
  // The card's own AI and a scenario's first voice read every lorebook in play: nothing to choose.
  if (!ai?.lore) return null;
  const others = view.boxes.filter((b) => b.lore !== undefined && b.lore !== ai.lore!.own);
  if (others.length === 0) return null;
  const known = ai.lore.known;
  return (
    <div data-ai-shared-lore className="space-y-1">
      <div className={labelClass}>{t("blueprint.aiForm.alsoKnows")}</div>
      {others.map((box) => (
        <Check
          key={box.id}
          label={box.title}
          checked={known.includes(box.lore!)}
          disabled={readOnly}
          onChange={(on) => updateWorldbook(book.id, { station: { ...book.station, sees: { ...book.station?.sees, lore: toggledLore(known, box.lore!, on) } } } as never)}
        />
      ))}
    </div>
  );
}
