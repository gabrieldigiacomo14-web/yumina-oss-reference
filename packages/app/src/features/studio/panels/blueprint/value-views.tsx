import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus, X } from "lucide-react";
import type { Variable } from "@yumina/engine";
import { cn } from "@/lib/utils";
import {
  fieldText,
  parseFieldEdit,
  shapeOf,
  withField,
  withNewItem,
  withoutItem,
} from "./value-shape";

/*
 * A list drawn the way the game uses it: the things in it, one card each,
 * written in place.
 */

// ── lists ────────────────────────────────────────────────────────────

/** A field's value, written in place. */
function InlineText({ value, onCommit, readOnly, className }: { value: string; onCommit: (text: string) => void; readOnly?: boolean; className?: string }) {
  const [editing, setEditing] = useState(false);
  if (editing && !readOnly) {
    return (
      <textarea
        autoFocus
        defaultValue={value === "—" ? "" : value}
        rows={Math.min(6, Math.max(1, Math.ceil(value.length / 28)))}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape") setEditing(false);
          if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); }
        }}
        onBlur={(e) => {
          if (e.target.value !== value) onCommit(e.target.value);
          setEditing(false);
        }}
        className={cn("w-full resize-none rounded border border-[rgba(240,198,116,0.45)] bg-black/40 px-1 py-0.5 outline-none", className)}
      />
    );
  }
  return (
    <button
      type="button"
      disabled={readOnly}
      onClick={() => setEditing(true)}
      className={cn("block w-full whitespace-pre-wrap break-words rounded px-1 py-0.5 text-left transition-colors enabled:hover:bg-white/[0.06]", className)}
    >
      {value}
    </button>
  );
}

export function ValueCards({ variable, onCommit, readOnly }: {
  variable: Variable;
  onCommit: (value: Variable["defaultValue"]) => void;
  readOnly?: boolean;
}) {
  const { t } = useTranslation("editor");
  const value = variable.defaultValue;
  const shape = shapeOf(value);
  if (!shape) return null;

  if (shape.kind === "words") {
    return (
      <div data-viz="words" className="mb-2 flex flex-wrap gap-1.5">
        {shape.items.map((word, i) => (
          <span key={i} className="group/word flex items-center gap-1 rounded-full bg-white/[0.06] py-0.5 pl-2.5 pr-1 text-[11.5px] text-foreground/85">
            {fieldText(word)}
            {!readOnly && (
              <button type="button" aria-label={t("blueprint.viz.remove")} onClick={() => onCommit((value as unknown[]).filter((_, j) => j !== i) as Variable["defaultValue"])}
                className="rounded-full p-0.5 text-muted-foreground/50 opacity-0 hover:text-foreground group-hover/word:opacity-100">
                <X className="h-2.5 w-2.5" />
              </button>
            )}
          </span>
        ))}
        {!readOnly && (
          <input
            placeholder="+"
            onKeyDown={(e) => {
              e.stopPropagation();
              const text = (e.target as HTMLInputElement).value.trim();
              if (e.key === "Enter" && text) {
                const sample = shape.items[0];
                onCommit([...(value as unknown[]), typeof sample === "number" && Number.isFinite(Number(text)) ? Number(text) : text] as Variable["defaultValue"]);
                (e.target as HTMLInputElement).value = "";
              }
            }}
            className="h-6 w-16 rounded-full border border-dashed border-white/15 bg-transparent px-2 text-[11.5px] outline-none focus:w-28 focus:border-[rgba(240,198,116,0.45)]"
          />
        )}
      </div>
    );
  }

  const commit = (next: unknown) => onCommit(next as Variable["defaultValue"]);
  return (
    <div data-viz="cards" className="mb-2 grid grid-cols-2 gap-2">
      {shape.items.map((item) => (
        <article key={item.key} className="group/card relative min-w-0 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2 pb-2 pt-1.5">
          {item.titleField ? (
            <InlineText
              value={item.title}
              readOnly={readOnly}
              onCommit={(text) => commit(withField(value, item.key, item.titleField!, text))}
              className="pr-5 text-[12px] font-semibold text-foreground"
            />
          ) : (
            <p className="truncate px-1 py-0.5 pr-5 text-[12px] font-semibold text-foreground">{item.title}</p>
          )}
          <dl className="mt-0.5 space-y-0.5">
            {/* The id is how the game finds the item: kept, last and faint. */}
            {[...item.fields.filter((f) => f.name !== "id"), ...item.fields.filter((f) => f.name === "id")].map((f) => (
              <div key={f.name} className="min-w-0">
                <dt className="px-1 text-[9.5px] uppercase tracking-wide text-muted-foreground/45">{f.name}</dt>
                <dd>
                  <InlineText
                    value={fieldText(f.value)}
                    readOnly={readOnly}
                    onCommit={(text) => commit(withField(value, item.key, f.name, parseFieldEdit(f.value, text)))}
                    className={f.name === "id" ? "font-mono text-[10px] text-muted-foreground/45" : "text-[11px] leading-snug text-foreground/75"}
                  />
                </dd>
              </div>
            ))}
          </dl>
          {!readOnly && (
            <button
              type="button"
              aria-label={t("blueprint.viz.remove")}
              onClick={() => commit(withoutItem(value, item.key))}
              className="absolute right-1 top-1 rounded p-0.5 text-muted-foreground/50 opacity-0 transition-opacity hover:bg-white/10 hover:text-foreground group-hover/card:opacity-100"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </article>
      ))}
      {!readOnly && (
        <button
          type="button"
          aria-label={t("blueprint.viz.add")}
          onClick={() => {
            const n = shape.items.length + 1;
            let key = `item_${n}`;
            const taken = new Set(shape.items.map((i) => i.key));
            for (let k = n; taken.has(key); k++) key = `item_${k}`;
            commit(withNewItem(value, key));
          }}
          className="flex min-h-[64px] items-center justify-center rounded-lg border border-dashed border-white/[0.1] text-muted-foreground/50 transition-colors hover:border-[rgba(240,198,116,0.4)] hover:text-foreground"
        >
          <Plus className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
