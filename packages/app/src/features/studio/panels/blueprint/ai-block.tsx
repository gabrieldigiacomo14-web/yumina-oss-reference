/**
 * One AI as a block of its own, in the column beside the card's tile.
 *
 * Its head says who it is, when it activates and on which model. Under it, a line each: what it
 * GETS, what it KNOWS, what it DOES (the part ids stay in / knows / out: the wires land on them). Every word is the engine's picture of the card (`cardMapOf`); the
 * sizes are ai-blocks-layout.ts's, the same ones the board placed the column with.
 *
 * Each line carries a wire handle on its left edge: when this AI is in hand, the board draws a line
 * from every block it knows to KNOWS, from the player's screen to IN when the game calls it, and from
 * OUT back to what it changes.
 *
 * On a card with several AIs each is folded to one row (its pill, when it runs, its model), so the
 * whole cast reads at a glance; the one picked opens to its three lines, and picking another folds
 * it again. A card's only AI stands open: there is nothing else to pick.
 *
 * A click picks it (the lamp, its lines and the quiet of what it does not use stay until another is
 * picked); its settings open from the head of the picked block, on a double click, or on Enter. Two
 * things change in place on the picked block, the two most asked for: which other lorebooks it knows
 * (a + at the end of KNOWS, an x on one it was given by name) and its model (the chip opens the same
 * fields its settings page has).
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Handle, Position } from "@xyflow/react";
import { AlignLeft, Bot, Gamepad2, Image as ImageIcon, Keyboard, Maximize2, Mic, Plus, Trash2, Video, Volume2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { MapAi, PlaceAiRow, Worldbook } from "@yumina/engine";
import { cn } from "@/lib/utils";
import { useEditorStore } from "@/stores/editor";
import { StationModelFields } from "@/features/editor/components/module/module-console";
import { KIND_CHIP, KIND_INK } from "./kind-ink";
import { AI_BLOCK_GAP, AI_CHIP_H, AI_FOLD_H, AI_HEAD_H, AI_LABEL_W, aiBlockShape, type AiBlockWords, type AiChip, type AiPartId } from "./ai-blocks-layout";

/** The handle a line to one of an AI's three lines lands on. */
export const aiPartHandle = (key: string, part: AiPartId) => `ai|${key}|${part}`;

const ICON: Record<string, typeof Bot> = { type: Keyboard, mic: Mic, game: Gamepad2, words: AlignLeft, speech: Volume2, picture: ImageIcon, video: Video, ai: Bot };
/** The dot on a chip: the colour of the block it names (kind-ink.ts), so a chip and its block agree. */
const DOT: Record<NonNullable<AiChip["kind"]>, string> = {
  lore: "bg-[oklch(0.78_0.1_300)]",
  val: "bg-[oklch(0.8_0.09_235)]",
  mem: "bg-[oklch(0.82_0.1_125)]",
  game: "bg-[oklch(0.78_0.1_20)]",
};

function Chip({ chip, onStop, stopLabel, onGo }: { chip: AiChip; onStop?: () => void; stopLabel?: string; onGo?: () => void }) {
  const Icon = chip.icon ? ICON[chip.icon] : undefined;
  return (
    <span
      title={chip.amount ? `${chip.text} · ${chip.amount}` : chip.text}
      data-ai-chip-box={chip.box}
      data-ai-chip-kind={chip.kind}
      // What it names is somewhere on the board: a click goes there.
      {...(onGo ? { role: "button", tabIndex: 0, onClick: (e: React.MouseEvent) => { e.stopPropagation(); onGo(); }, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter") { e.stopPropagation(); onGo(); } } } : {})}
      className={cn(
        "group/chip inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full px-2.5 text-[11.5px] leading-none",
        onGo && "nodrag cursor-pointer hover:ring-1 hover:ring-white/25",
        chip.muted ? "bg-white/[0.04] text-muted-foreground" : chip.kind ? "bg-white/[0.07] text-foreground/90" : "border border-white/[0.14] text-foreground/90",
      )}
      style={{ height: AI_CHIP_H }}
    >
      {chip.kind ? <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT[chip.kind])} /> : Icon ? <Icon className="h-3 w-3 shrink-0 opacity-80" /> : null}
      <span className="min-w-0 truncate">{chip.text}</span>
      {chip.amount && <span className={cn("shrink-0 text-muted-foreground", onStop && "group-hover/chip:hidden")}>{chip.amount}</span>}
      {/* A lorebook it was given by name: pointed at, the amount gives way to the way to take it back. */}
      {onStop && (
        <button type="button" data-ai-knows-stop={chip.box} title={stopLabel} aria-label={stopLabel}
          className="nodrag -mr-1 hidden shrink-0 rounded-full p-0.5 text-muted-foreground hover:bg-white/10 hover:text-foreground focus-visible:inline-flex group-hover/chip:inline-flex"
          onClick={(e) => { e.stopPropagation(); onStop(); }}>
          <X className="h-3 w-3" />
        </button>
      )}
    </span>
  );
}

/** A small sheet hung under a control of the block, on the page (the block clips what hangs past it). */
function Hung({ at, onClose, children, mark }: { at: DOMRect; onClose: () => void; children: React.ReactNode; mark: string }) {
  return createPortal(
    <>
      <div className="fixed inset-0 z-[90]" onClick={(e) => { e.stopPropagation(); onClose(); }} onContextMenu={(e) => { e.preventDefault(); onClose(); }} />
      <div {...{ [mark]: "" }} className="studio-pill fixed z-[91] min-w-[176px] max-w-[300px] overflow-hidden rounded-xl border py-1 text-foreground"
        style={{ left: Math.min(at.left, window.innerWidth - 312), top: Math.min(at.bottom + 6, window.innerHeight - 260) }}
        onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") onClose(); }}>
        {children}
      </div>
    </>,
    document.body,
  );
}

/** The model fields of the AI's settings page, hung under its model chip. */
function ModelSheet({ bookId, onChanged }: { bookId: string; onChanged?: () => void }) {
  const book = useEditorStore((s) => (s.worldDraft.worldbooks ?? []).find((b) => b.id === bookId)) as Worldbook | undefined;
  if (!book?.station) return null;
  return (
    <div className="studio-classic px-3 py-2">
      <StationModelFields book={book} onChange={(patch) => { useEditorStore.getState().updateWorldbook(bookId, patch); onChanged?.(); }} />
    </div>
  );
}

/** The other lorebooks an AI may be given, and which it has: the engine's `MapAi.lore` and the card's lorebooks. */
export interface AiLoreChoice { known: string[]; others: { lore: string; title: string }[]; onShare: (lore: string, on: boolean) => void }

export interface AiBlockProps {
  row: PlaceAiRow;
  ai: MapAi | undefined;
  /** Its own colour, the one its pills on the boxes wear; the AIs' pink without one. */
  colour?: string;
  words: AiBlockWords;
  /** Its settings are open: lit by the lamp, as a selected block is. */
  open: boolean;
  /** It is the picked AI: lit the same way, with its lines drawn and its controls out. */
  picked?: boolean;
  /** One row only: who, when and on which model. The picked AI, and a card's only AI, are never folded. */
  folded?: boolean;
  /** A click: pick it. Its settings open from `onOpen` (the head's control, a double click, Enter). */
  onPick?: () => void;
  /** Which other lorebooks it may be given; absent for an AI that reads every lorebook in play. */
  lore?: AiLoreChoice;
  /** Its model was changed in place. */
  onModelChanged?: () => void;
  /** Its place in the turn, when several answer the player. */
  order?: number;
  ran?: boolean;
  readOnly?: boolean;
  onOpen: () => void;
  onHover?: (on: boolean) => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  /** Give it a name of the creator's own: the words, or null when they changed their mind. */
  onRename?: (name: string | null) => void;
  /** The name is being typed (asked from its menu). */
  renaming?: boolean;
  /** Take it off the card; `ask` hands a call in the code to the assistant. */
  removal?: { how: "remove" | "ask"; run: () => void } | null;
  /** A call written in the code: ask the assistant to declare it on the card. */
  onMove?: () => void;
  /** A chip that names a block on the board was clicked: go there. */
  onGoTo?: (box: string) => void;
  /** Drawn over the board, not on it (the picked AI held on screen): no line ends, and a way to let it go. */
  pinned?: { onClose: () => void; closeLabel: string };
}

/** The model as a folded row says it: the icon already says text, voice or picture, so the words after it are enough. */
const shortModel = (text: string) => { const at = text.indexOf(" · "); return at > 0 ? text.slice(at + 3) : text; };
const HIDDEN_HANDLE = "!pointer-events-none !h-px !min-h-0 !w-px !min-w-0 !border-0 !bg-transparent !opacity-0";

export function AiBlock({ row, ai, colour, words, open, picked, folded, order, ran, readOnly, onOpen, onPick, lore, onModelChanged, onHover, onContextMenu, onRename, renaming, removal, onMove, onGoTo, pinned }: AiBlockProps) {
  const { t } = useTranslation("editor");
  // Its name being typed: asked from its menu, or a click on the name of the AI picked.
  const [naming, setNaming] = useState(false);
  useEffect(() => { if (renaming) setNaming(true); }, [renaming]);
  const named = (name: string | null) => { setNaming(false); onRename?.(name); };
  const nameField = (cls: string) => (
    <input
      autoFocus
      data-ai-name-input=""
      defaultValue={row.name}
      maxLength={60}
      aria-label={String(t("blueprint.aiBlock.rename"))}
      onFocus={(e) => e.currentTarget.select()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") named(e.currentTarget.value);
        if (e.key === "Escape") named(null);
      }}
      onBlur={(e) => named(e.currentTarget.value)}
      className={cn("nodrag min-w-0 rounded-md border border-white/25 bg-black/40 px-1.5 text-foreground outline-none focus:border-white/45", cls)}
    />
  );
  const [copied, setCopied] = useState(false);
  const [hung, setHung] = useState<{ what: "lore" | "model"; at: DOMRect } | null>(null);
  // A double click opens its settings. Heard on the block itself and kept from the board, whose own
  // answer to a double click is to zoom in (the column is not a node the board drags, so the board
  // does not spare it): the settings opened and were lost in the same move.
  const root = useRef<HTMLDivElement>(null);
  const openRef = useRef(onOpen);
  openRef.current = onOpen;
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const twice = (e: MouseEvent) => {
      e.stopPropagation();
      if (!(e.target as Element | null)?.closest?.("button, input, textarea")) openRef.current();
    };
    el.addEventListener("dblclick", twice);
    return () => el.removeEventListener("dblclick", twice);
  }, []);
  const canEdit = !!picked && !readOnly;
  const givable = canEdit && lore ? lore.others.filter((o) => !lore.known.includes(o.lore)) : [];
  // Its model is the AI's own to set when it is an AI the card declares (the card's chat AI answers on the player's).
  const modelOpens = canEdit && !!row.bookId && !!ai && !ai.code;
  const shape = aiBlockShape(ai, row, words, undefined, folded);
  // The chips standing for many lorebooks that were laid out by a click, by their boxes.
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(() => new Set());
  // Folded, it is its pill: the one its boxes wear (box-users.tsx), with its icon, so the row and the pills on the board are one thing.
  const tone = colour ?? "#f0abcf";
  const pill = (
    <span data-ai-pill="" data-ai-colour={colour} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 text-[12px] font-semibold leading-[22px]"
      style={{ color: tone, borderColor: `${tone}66`, backgroundColor: `${tone}1c` }}>
      {order ? <span data-ai-order className="text-[11px]">{order}</span> : <Bot className="h-3.5 w-3.5 shrink-0" />}
      {naming && onRename ? nameField("h-[20px] w-36 text-[12px] font-semibold") : <span data-ai-type={row.type} className="whitespace-nowrap">{row.name}</span>}
    </span>
  );
  // A call the code makes itself, with nothing said of it: its name already says where it is written.
  const when = ai?.code ? ai.when : ai?.when || row.short || row.job;
  const label: Record<AiPartId, string> = { in: t("blueprint.cardMap.in"), knows: t("blueprint.cardMap.knows"), out: t("blueprint.cardMap.out") };
  const ModelIcon = ai ? ICON[ai.model.icon] : undefined;
  return (
    <div
      ref={root}
      data-place-ai={row.key}
      data-ai-block=""
      data-ai-open={open ? "" : undefined}
      data-ai-folded={folded ? "" : undefined}
      role="button"
      tabIndex={0}
      draggable={!!row.bookId && !readOnly && !pinned}
      onDragStart={row.bookId ? (e) => {
        e.stopPropagation();
        e.dataTransfer.setData("application/yumina-ai", row.bookId!);
        e.dataTransfer.effectAllowed = "move";
      } : undefined}
      onClick={(e) => { e.stopPropagation(); if (onPick) onPick(); else onOpen(); }}
      onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === "Enter") { e.stopPropagation(); onOpen(); } }}
      data-ai-picked={picked ? "" : undefined}
      onMouseEnter={onHover ? () => onHover(true) : undefined}
      onMouseLeave={onHover ? () => onHover(false) : undefined}
      onContextMenu={onContextMenu}
      className={cn(
        "group/airow nodrag studio-glass relative cursor-pointer overflow-hidden border text-left", folded ? "rounded-xl" : "rounded-2xl", " transition-[box-shadow,border-color,opacity] duration-150 hover:border-white/[0.16]",
        (row.away || row.off) && "opacity-55",
        (open || picked) && "studio-lamp-ring z-[1]",
      )}
      style={pinned ? undefined : { marginBottom: AI_BLOCK_GAP }}
    >
      {/* Folded: where a line to this AI lands while the pointer is on its row (its three lines are not drawn). */}
      {folded && !pinned && (["in", "knows", "out"] as const).map((part) => (
        <Handle key={part} id={aiPartHandle(row.key, part)} type="target" position={Position.Left} isConnectable={false} className={HIDDEN_HANDLE} />
      ))}
      {folded && !pinned && <Handle id={`${aiPartHandle(row.key, "out")}|from`} type="source" position={Position.Right} isConnectable={false} className={HIDDEN_HANDLE} />}
      <div className="flex items-center gap-2.5 px-3" style={{ height: folded ? AI_FOLD_H : AI_HEAD_H }}>
        {folded ? (
          <>
            {pill}
            {ran && <span data-ai-ran="" className="shrink-0 rounded bg-emerald-500/20 px-1 text-[9px] font-bold leading-[16px] text-emerald-300">{t("blueprint.lineup.ran")}</span>}
            {row.off && <span className="shrink-0 text-[10.5px] text-muted-foreground">{t("blueprint.placeAis.off")}</span>}
            <span data-ai-short title={when || undefined} className="min-w-0 flex-1 truncate text-[11.5px] leading-[16px] text-muted-foreground">{when}</span>
          </>
        ) : (
          <>
        <span data-ai-colour={colour} className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-lg", !colour && KIND_CHIP.ais, !colour && KIND_INK.ais)} style={colour ? { color: colour, backgroundColor: `${colour}26` } : undefined}>
          {order ? <span data-ai-order className="text-[11px] font-semibold">{order}</span> : <Bot className="h-3.5 w-3.5" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            {naming && onRename ? nameField("h-[22px] w-full max-w-[240px] text-[13px] font-semibold") : (
              <span data-ai-type={row.type}
                title={canEdit && onRename ? String(t("blueprint.aiBlock.rename")) : undefined}
                onClick={canEdit && onRename ? (e) => { e.stopPropagation(); setNaming(true); } : undefined}
                className={cn("min-w-0 truncate text-[13px] font-semibold leading-[18px] text-foreground", canEdit && onRename && "cursor-text rounded hover:bg-white/[0.06]")}>{row.name}</span>
            )}
            {ran && <span data-ai-ran="" className="shrink-0 rounded bg-emerald-500/20 px-1 text-[9px] font-bold leading-[16px] text-emerald-300">{t("blueprint.lineup.ran")}</span>}
            {row.off && <span className="shrink-0 text-[10.5px] text-muted-foreground">{t("blueprint.placeAis.off")}</span>}
          </div>
          <div className="flex min-w-0 items-center gap-1.5 text-[11.5px] leading-[16px] text-muted-foreground">
            {when && <span data-ai-short className="min-w-0 truncate">{when}</span>}
          </div>
        </div>
          </>
        )}
        {onMove && (
          <button
            type="button"
            data-ai-move={row.key}
            className="nodrag hidden shrink-0 rounded-full border border-white/15 px-2 text-[10.5px] leading-[20px] text-foreground/85 hover:border-white/30 focus-visible:inline-block group-hover/airow:inline-block"
            onClick={(e) => { e.stopPropagation(); onMove(); }}
          >
            {t("blueprint.cardMap.move.one")}
          </button>
        )}
        {removal && (
          <button
            type="button"
            data-place-ai-trash={row.key}
            title={String(t(removal.how === "ask" ? "blueprint.placeAis.removeAsk" : "blueprint.aiForm.remove"))}
            aria-label={String(t(removal.how === "ask" ? "blueprint.placeAis.removeAsk" : "blueprint.aiForm.remove"))}
            className="nodrag hidden shrink-0 rounded p-0.5 text-muted-foreground hover:text-rose-300 focus-visible:inline-block group-hover/airow:inline-block"
            onClick={(e) => { e.stopPropagation(); removal.run(); }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
        {ai && !ai.code && folded && (
          <span data-ai-model title={ai.model.text} className={cn("inline-flex max-w-[44%] shrink-0 items-center gap-1.5 rounded-md bg-white/[0.05] px-2 text-[11px] leading-[22px] text-foreground/70", (onMove || removal) && "group-hover/airow:hidden")}>
            {ModelIcon && <ModelIcon className="h-3 w-3 shrink-0 opacity-80" />}
            <span className="truncate">{shortModel(ai.model.text)}</span>
          </span>
        )}
        {ai && !ai.code && !folded && (modelOpens ? (
          <button type="button" data-ai-model="" title={String(t("blueprint.aiSection.runsOn"))}
            className="nodrag inline-flex max-w-[58%] shrink-0 items-center gap-1.5 rounded-md bg-white/[0.07] px-2 text-[11px] leading-[22px] text-foreground/85 hover:bg-white/[0.12]"
            onClick={(e) => { e.stopPropagation(); setHung({ what: "model", at: e.currentTarget.getBoundingClientRect() }); }}>
            {ModelIcon && <ModelIcon className="h-3 w-3 shrink-0 opacity-80" />}
            <span className="truncate">{ai.model.text}</span>
          </button>
        ) : (
          <span data-ai-model className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-md bg-white/[0.05] px-2 text-[11px] leading-[22px] text-foreground/70", "max-w-[58%]", (onMove || removal) && !picked && "group-hover/airow:hidden")}>
            {ModelIcon && <ModelIcon className="h-3 w-3 shrink-0 opacity-80" />}
            <span className="truncate">{ai.model.text}</span>
          </span>
        ))}
        {/* Its settings: the board's own "open" mark, standing on the picked block so the way in is never a guess.
            The mark alone, named on hover and to a screen reader: with the words beside it the model was
            cut to "Text · the play…", and a head on two lines made every block jump as it was picked. */}
        {onPick && !folded && (
          <button type="button" data-ai-open-settings={row.key} title={String(t("blueprint.placeAis.open"))} aria-label={String(t("blueprint.placeAis.open"))}
            className={cn("nodrag h-[22px] w-[26px] shrink-0 place-items-center rounded-md text-foreground/85 hover:bg-white/[0.16] hover:text-foreground", picked ? "grid bg-white/[0.1]" : "hidden focus-visible:grid group-hover/airow:grid")}
            onClick={(e) => { e.stopPropagation(); onOpen(); }}>
            <Maximize2 className="h-3 w-3" />
          </button>
        )}
        {pinned && (
          <button type="button" data-ai-unpin="" title={pinned.closeLabel} aria-label={pinned.closeLabel}
            className="nodrag grid h-[22px] w-[22px] shrink-0 place-items-center rounded-md text-foreground/70 hover:bg-white/[0.12] hover:text-foreground"
            onClick={(e) => { e.stopPropagation(); pinned.onClose(); }}>
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        {ai?.code && <span data-ai-in-code className={cn("shrink-0 rounded-md bg-zinc-400/15 px-2 text-[11px] leading-[22px] text-zinc-300", (onMove || removal) && "group-hover/airow:hidden")}>{t("blueprint.aiBand.inCode")}</span>}
      </div>
      {shape.parts.map((part) => (
        <div key={part.id} data-ai-part={part.id} className="relative flex items-start border-t border-white/[0.05] px-3 py-1.5">
          {/* Where a line to this AI lands: no dot of its own, the line's end is enough. */}
          {!pinned && <Handle id={aiPartHandle(row.key, part.id)} type="target" position={Position.Left} isConnectable={false} className="!pointer-events-none !h-px !min-h-0 !w-px !min-w-0 !border-0 !bg-transparent !opacity-0" />}
          {part.id === "out" && !pinned && <Handle id={`${aiPartHandle(row.key, "out")}|from`} type="source" position={Position.Right} isConnectable={false} className="!pointer-events-none !h-px !min-h-0 !w-px !min-w-0 !border-0 !bg-transparent !opacity-0" />}
          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.06em] text-muted-foreground/80" style={{ width: AI_LABEL_W, lineHeight: `${AI_CHIP_H}px` }}>{label[part.id]}</span>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {part.chips.flatMap((chip): AiChip[] => (chip.members && unfolded.has(chip.box!) ? [...chip.members, { ...chip, text: String(t("studio.parts.collapse")), amount: undefined, kind: undefined, box: undefined, icon: undefined, members: chip.members, muted: true }] : [chip])).map((chip, i, chips) => {
              // Many lorebooks known the same way stand as one chip: a click lays them out, and folds them again.
              if (chip.members) {
                const key = chip.box ?? part.chips.find((c) => c.members === chip.members)!.box!;
                return <Chip key={i} chip={chip} onGo={() => setUnfolded((was) => { const next = new Set(was); if (next.has(key)) next.delete(key); else next.add(key); return next; })} />;
              }
              const given = part.id === "knows" && canEdit && lore && chip.box?.startsWith("lore:") ? chip.box.slice(5) : undefined;
              const one = <Chip key={i} chip={chip} stopLabel={String(t("blueprint.aiBlock.stopSharing"))}
                onGo={onGoTo && chip.box && chip.box !== "game" && !chip.muted ? () => onGoTo(chip.box!) : undefined}
                onStop={given !== undefined && lore!.known.includes(given) ? () => lore!.onShare(given, false) : undefined} />;
              // Another lorebook for it to know: the ones it has not got, one click each. The + keeps to
              // the last chip, so when the line is full the two go down together and it never stands alone.
              if (!(part.id === "knows" && givable.length > 0 && i === chips.length - 1)) return one;
              return (
                <span key={i} className="inline-flex min-w-0 max-w-full items-center gap-1.5">
                  {one}
                  <button type="button" data-ai-knows-add="" title={String(t("blueprint.aiForm.alsoKnows"))} aria-label={String(t("blueprint.aiForm.alsoKnows"))}
                    className="nodrag grid shrink-0 place-items-center rounded-full border border-white/[0.14] text-muted-foreground hover:border-white/30 hover:text-foreground"
                    style={{ height: AI_CHIP_H, width: AI_CHIP_H }}
                    onClick={(e) => { e.stopPropagation(); setHung({ what: "lore", at: e.currentTarget.getBoundingClientRect() }); }}>
                    <Plus className="h-3 w-3" />
                  </button>
                </span>
              );
            })}
            {/* The words the game calls it with: code, so set as code. A click copies them. */}
            {part.id === "in" && ai?.call && (
              <button
                type="button"
                data-ai-call=""
                title={String(t("blueprint.aiBlock.copyCall"))}
                className="nodrag max-w-full shrink-0 cursor-copy truncate rounded-md border border-white/10 bg-black/25 px-2 font-mono text-[10.5px] text-foreground/70 hover:border-white/25 hover:text-foreground"
                style={{ height: AI_CHIP_H }}
                onClick={(e) => {
                  e.stopPropagation();
                  void navigator.clipboard?.writeText(ai.call!).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1400); });
                }}
              >
                {copied ? t("blueprint.aiBlock.copied") : ai.call}
              </button>
            )}
          </div>
        </div>
      ))}
      {hung?.what === "lore" && lore && (
        <Hung at={hung.at} onClose={() => setHung(null)} mark="data-ai-knows-list">
          <div className="px-3 pb-1 pt-1.5 text-[10.5px] font-semibold text-muted-foreground">{t("blueprint.aiForm.alsoKnows")}</div>
          {givable.map((o) => (
            <button key={o.lore} type="button" data-ai-knows-pick={o.lore} className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] hover:bg-white/[0.08]"
              onClick={() => { lore.onShare(o.lore, true); setHung(null); }}>
              <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT.lore)} /><span className="min-w-0 truncate">{o.title}</span>
            </button>
          ))}
        </Hung>
      )}
      {hung?.what === "model" && row.bookId && (
        <Hung at={hung.at} onClose={() => setHung(null)} mark="data-ai-model-sheet">
          <ModelSheet bookId={row.bookId} onChanged={onModelChanged} />
        </Hung>
      )}
    </div>
  );
}
